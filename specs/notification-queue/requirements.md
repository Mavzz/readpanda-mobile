# Notification Queue: Requirements

Status: Draft <!-- Draft → Approved -->
Design handoff: none. Nothing in the app changes; all the work is in `readpanda/packages/api-go`.

## Goal
The API sends its own pushes, and that causes three problems. Posting a comment, joining a room or picking a book waits for Firebase, up to 5 seconds when it's slow. The new-book announcement sends after the response, when Cloud Run throttles the CPU, so some pushes may never go out. And a push that fails is logged and forgotten. This moves every push onto a Google Cloud Tasks queue: the request saves the inbox row, hands the push over and answers, and the queue retries failures for up to an hour.

## Out of scope
- Any app or portal change. Push text and payload stay as they are.
- Changing who is notified, the wording, or the 30-minute bundling window (`specs/room-notifications`).
- Pushing "{n} new comments" when a bundling window ends. Today the last comments in a burst wait for the next comment to push; that stays.
- Moving book metadata enrichment (`metadata.EnrichInBackground`) onto a queue. It has the same after-the-response risk, but it's separate work.
- Retrying inbox rows. They're written in the request, as today.
- Kafka, Pub/Sub, or a separate worker service.

## Flows

### A room event (reply, comment, join, book pick)
```mermaid
sequenceDiagram
    autonumber
    actor A as Ann
    participant API
    participant DB as Database
    participant Q as Cloud Tasks
    participant F as Firebase
    actor B as Bob
    A->>API: Posts a comment
    API->>DB: Save the comment, then Bob's inbox row (R1.1)
    API->>Q: Add one job naming the inbox rows (R1.2)
    alt Job added
        API-->>A: Saved, without waiting for Firebase (R1.2)
        Q->>API: Run the job, signed by Google (R5.1)
        API->>DB: Read the rows and the readers' devices (R3.1)
        API->>Q: Add one job per device (R2.1)
        Q->>API: Run a device's job
        API->>F: Send the push (R1.3)
        F-->>B: Banner with sound
    else Queue unavailable
        API->>F: Send directly, 5s at most (R4.1)
        F-->>B: Banner with sound
        API-->>A: Saved (R4.2)
    end
```

### One device's push, and its retries
```mermaid
sequenceDiagram
    autonumber
    participant Q as Cloud Tasks
    participant API
    participant DB as Database
    participant F as Firebase
    Q->>API: Run the device's job
    API->>DB: Still unread, switched on, and this reader's device?
    alt Over an hour old
        API-->>Q: Done: dropped and logged (R2.3)
    else Read, deleted, switched off or signed out
        API-->>Q: Done: nothing to send (R3.1, R3.2)
    else Still wanted
        API->>F: Send the push
        alt Sent
            F-->>API: OK
            API-->>Q: Done
        else Temporary failure
            F-->>API: Busy, down or timed out
            API-->>Q: Failed, try again later (R2.2)
        else Device no longer registered
            F-->>API: Unknown token
            API->>DB: Forget the device (R2.4)
            API-->>Q: Done
        else Permanent failure
            F-->>API: Rejected
            API-->>Q: Done: logged, not retried (R2.5)
        end
    end
```

### A new book announced to everyone
```mermaid
sequenceDiagram
    autonumber
    actor W as Writer
    participant API
    participant DB as Database
    participant Q as Cloud Tasks
    participant F as Firebase
    W->>API: Publishes a book with "notify readers" on
    API->>DB: Save the book and every reader's inbox row (R1.1)
    API->>Q: Add a job per 500 inbox rows (R1.4)
    API-->>W: Published (R1.2)
    loop Each job
        Q->>API: Run the job
        API->>Q: Add one job per device (R2.1)
    end
    loop Each device, a few at a time (R1.5)
        Q->>API: Run the device's job
        API->>F: Send the push (R1.3)
    end
```

## Requirements

### R1. Pushes go through the queue
**User story:** As a reader, I want my comment to post right away so that the app doesn't feel stuck while it tells other people.

**Acceptance criteria**
1. WHEN something notifies a reader THE server SHALL write the inbox row before it queues or sends any push.
2. WHILE the queue is configured and working THE request that caused a notification SHALL answer without waiting for Firebase. Queueing SHALL take at most 1 second per notification before R4 applies.
3. Every push type (`REPLY`, `ROOM_COMMENTS`, `ROOM_JOIN`, `ROOM_BOOK`, `NEW_BOOK`, `SYSTEM`) SHALL go through the queue, with the same title, sound and `data` keys as today, and the inbox row's current text as its body.
4. WHEN a book is announced THE server SHALL queue the pushes before the publish request answers. No push work SHALL depend on a goroutine that outlives its request.
5. THE queue SHALL run at most 10 jobs at once, so an announcement can't use up the API's database connections.

### R2. Retries
**User story:** As a reader, I want a notification to still reach me when Firebase has a bad few minutes.

**Acceptance criteria**
1. Each device's push SHALL succeed, fail and retry on its own. One failing device SHALL NOT cause another device to be pushed again.
2. WHEN a push fails for a temporary reason (network error, timeout, 429 or 5xx) THE server SHALL retry it with increasing gaps, starting at about 10 seconds and growing to at most 5 minutes.
3. WHEN a push still hasn't been sent an hour after its event THE server SHALL drop it and log that it did. The inbox row stays.
4. WHEN Firebase says a device is no longer registered THE server SHALL delete that device and not retry.
5. WHEN a push fails for any other reason (bad credentials, rejected payload) THE server SHALL log it and not retry.
6. IF the same push reaches an iPhone twice THEN the second SHALL replace the first instead of adding another banner. *(Cloud Tasks can, rarely, run a job twice.)*

### R3. A late push is still right
**User story:** As a reader, I don't want to be buzzed about something I've already seen or turned off.

**Acceptance criteria**
1. WHEN a push is about to be sent and its inbox row has been read or deleted THE server SHALL skip it. This covers deleted rooms and accounts, which take their rows with them.
2. WHEN the reader has switched that type off, or the device is no longer registered to them (signed out, or another account signed in) THE server SHALL skip it.
3. A push SHALL NOT reveal text the inbox row doesn't show. Locked room comments stay "commented on p. {page}" (`room-notifications` R2.3).

### R4. When the queue isn't there
**User story:** As the maintainer, I want a queue problem to slow pushes down, not stop them.

**Acceptance criteria**
1. IF a job can't be added to the queue THEN THE server SHALL log it and send those pushes directly before answering, giving up after 5 seconds.
2. A queue or push failure SHALL NOT fail the request that caused it.
3. WHERE the queue isn't configured (local development, tests) THE server SHALL send directly in the same way, and say so once at startup.
4. THE queue SHALL be switchable on and off with an environment variable and no code change. Jobs already queued when it's switched off SHALL still be sent.

### R5. Only the queue can run jobs
**User story:** As the maintainer, I want the job routes closed to everyone else, since the service is public.

**Acceptance criteria**
1. WHEN a job route is called without a valid Google-signed token for our tasks service account and our URL THE server SHALL answer 401 and send nothing. A reader's or admin's login token SHALL NOT work.
2. WHERE the job settings aren't configured THE job routes SHALL answer 404.
3. Jobs SHALL NOT contain notification text, names or emails. Device tokens SHALL NOT be written to the logs.

### R6. Setup and running it
**User story:** As the maintainer, I want to set this up once and see what it's doing.

**Acceptance criteria**
1. A re-runnable script SHALL create the queue, the tasks service account and the permissions they need.
2. `DEPLOYMENT.md` SHALL cover setup order, switching on and off, checking the queue, and the likely failures.
3. THE server SHALL log one line per notification with its type and how many devices were queued or sent, and one line for each push that's dropped or permanently fails.

## Open questions
- [x] Which pushes → all of them.
- [x] How long to retry → 1 hour.
- [x] Queue unavailable → send directly, 5 seconds at most.
- [x] End-of-window push and book metadata → not in this spec.
- [ ] Skipping pushes that were already read (R3.1) is assumed, not asked. OK?
- [ ] A reply can wait behind a large new-book announcement, because both use one queue (see "One queue" in `design.md`). Fine at today's size?
