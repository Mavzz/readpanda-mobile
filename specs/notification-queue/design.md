# Notification Queue: Design

## Approach
All paths are in `readpanda/packages/api-go`.

Everything that pushes already goes through `internal/notify` (`Send`, `RoomComment`, `ToAllUsersExcept`), so the handlers don't change. Each function still writes inbox rows in one SQL statement. What changes is the last step: instead of calling `pushToDevices`, it calls a new `dispatch(ids, …)` with the ids of the rows to push.

**Two kinds of job.**
1. **Fan-out job:** up to 500 notification ids. The request adds one (an announcement adds one per 500 rows). Running it finds the readers' devices and adds a device job for each.
2. **Device job:** one notification id and one device token. Running it sends one push.

One job per device is what makes R2.1 work: Cloud Tasks retries a whole job, so a job covering several devices would push again to the ones that had already worked. The fan-out step keeps the request to a single quick call however many devices there are.

**Jobs carry ids, not text** (R5.3). The handler reads the row when it runs, which also gives R3 for free: a read, deleted or switched-off row simply isn't returned. A consequence is that if a second comment arrives in the moment before the first is pushed, the push already says "2 new comments".

**The API runs its own jobs.** Cloud Tasks calls two routes on the existing Cloud Run service. While a job runs it's an ordinary request, so it gets full CPU. No new service.

**Retries.** The handler's status code decides: 2xx is finished, anything else is retried. So permanent failures, stale tokens and expired jobs all answer 204.

**The hour is checked in the handler**, against `created_at` in the job, so every drop is logged (R2.3). The queue has its own limit as a backstop for when the handler can't be reached. Cloud Tasks stops only once *both* `maxRetryDuration` and `maxAttempts` are reached, so both must be set; unlimited attempts would retry forever.

**Falling back.** If adding a job fails or takes over a second, those ids go to `pushToDevices`, today's parallel sender with its 5-second limit (R4.1). `NEW_BOOK` uses it too and loses its background goroutine (R1.4). In the fallback a large announcement may not reach everyone in 5 seconds; the log says how many were reached.

## Files
| File | Change |
|------|--------|
| `internal/pushqueue/pushqueue.go` | new: `Queue` interface and the Cloud Tasks client (`google.golang.org/api/cloudtasks/v2`, in a module we already use); job types, task names, "already exists" counted as success |
| `internal/notify/notify.go` | modified: `insert` returns row ids; new `dispatch` (queue, else direct); `pushToDevices` takes ids and loads its text through `loadDeliveries`; no goroutine in `ToAllUsersExcept` |
| `internal/notify/roomcomment.go` | modified: passes the ids to push to `dispatch` |
| `internal/notify/deliver.go` | new: `loadDeliveries` (the R3 query), `FanOut`, `DeliverToDevice` |
| `internal/notify/settings.go` | modified: a version of `switchedOn` that takes the type from the row, built from the same type → switch map |
| `internal/utils/push.go` | modified: `PushMessage.CollapseID` → `apns-collapse-id`; `IsTemporary(err)` |
| `internal/handlers/pushjobs.go` | new: the two job routes, token check, status codes |
| `internal/server/router.go` | modified: the two routes |
| `internal/config/config.go` | modified: the three settings below |
| `cmd/server/main.go` | modified: create the queue client at startup, log queue or direct |
| `internal/handlers/comments.go`, `internal/handlers/rooms.go` | modified: only the comments that say pushes finish before the answer |
| `scripts/setup_push_queue.sh` | new: see Setup |
| `DEPLOYMENT.md`, `ROUTES.md`, `.env.local.example` | modified |
| `internal/notify/*_test.go`, `internal/server/pushjobs_test.go`, `internal/pushqueue/pushqueue_test.go`, `internal/utils/push_test.go`, `internal/config/config_test.go` | new / modified |

In this repo, `specs/room-notifications/requirements.md` R5.6 says event pushes finish before the request answers. This feature replaces that, so R5.6 gets a note pointing here.

## Data and state
No schema change, no migration.

**Settings**

| Variable | Example | Use |
|---|---|---|
| `PUSH_QUEUE` | `projects/reanpanda-d3beb/locations/asia-south1/queues/push` | The queue to add to. Empty means send directly: this is the on/off switch (R4.4) |
| `PUSH_TASK_BASE_URL` | the Cloud Run service URL | Where jobs are sent, and the token's audience |
| `PUSH_TASK_SERVICE_ACCOUNT` | `push-tasks@reanpanda-d3beb.iam.gserviceaccount.com` | Who signs job requests |

The job routes depend only on the last two, so clearing `PUSH_QUEUE` stops new jobs while queued ones still drain. `PUSH_QUEUE` set without the other two is logged at startup and treated as off.

**Routes** (under `API_VERSION`, not for clients)

| Route | Body |
|---|---|
| `POST /internal/push/fanout` | `{ push_id, created_at, notification_ids }` |
| `POST /internal/push/device` | `{ push_id, created_at, notification_id, token }` |

| Answer | When |
|---|---|
| 204 | Sent, skipped, expired, stale device, permanent failure, or a body that can't be read (logged; retrying wouldn't help) |
| 401 | Bad or missing token |
| 404 | Settings missing |
| 503 | Temporary Firebase failure, database error, or a device job that couldn't be added |

`push_id` is a new UUID for each dispatch. It does two things:
- **Device job names** are `sha256(push_id, notification_id, token)`. If a fan-out job is retried halfway, devices already queued are refused as duplicates. The fan-out job itself has no name, because named tasks are slower to create and a reader is waiting on that one.
- **`apns-collapse-id`** is the `push_id`, so a push sent twice shows once (R2.6). It isn't the notification id, because a bundled row pushes again in later windows and those are separate banners today.

**Token check:** `idtoken.Validate` (already used for Google sign-in) with `PUSH_TASK_BASE_URL` as the audience, then `email` must equal `PUSH_TASK_SERVICE_ACCOUNT` and `email_verified` be true.

**Queue settings**

| Setting | Value | Why |
|---|---|---|
| Max concurrent | 10 | Same as today's `pushWorkers`; `database.go` sets no connection limit and Supabase's pooler has one |
| Backoff | 10s, doubling, to 300s | R2.2 |
| Max retry duration / attempts | 3900s / 5 | Backstop just past the handler's hour |
| Job deadline | 15s device, 60s fan-out | The Firebase call itself gets 10s |

## Setup
`scripts/setup_push_queue.sh`, in the style of `setup_github_deploy.sh`, run once by a project owner:
1. Enable `cloudtasks.googleapis.com`.
2. Create or update the `push` queue in `asia-south1`.
3. Create the `push-tasks` service account. It needs no roles: the service is public and the handler checks the token.
4. Let the runtime account add jobs (`roles/cloudtasks.enqueuer`, on the queue) and sign as `push-tasks` (`roles/iam.serviceAccountUser`, on that account only).

**Rollout:** run the script → deploy the code (still sends directly) → set the two `PUSH_TASK_*` values → set `PUSH_QUEUE`. Add all three to `env.yaml` too, because a manual deploy with `--env-vars-file` replaces every variable.

**Switching off:** clear `PUSH_QUEUE` and keep the other two until the queue is empty. Rolling back to a revision without the job routes loses whatever is queued; the inbox rows are safe.

## Navigation
None.

## Edge cases
- **Adding a job times out but it was added:** both the direct send and the job push. They share a `push_id`, so an iPhone shows one banner.
- **Some of an announcement's jobs fail to add:** only those rows are sent directly.
- **Reader has no devices:** the fan-out job adds nothing. Inbox only, as today.
- **Reader registers a new phone after the event:** not pushed if the fan-out has already run.
- **Reader opens the notification on one device while another is retrying:** the retry is skipped (R3.1).
- **Reader blocks the other person during a retry:** the push may still arrive. Rows don't record who caused them; blocks are applied when the row is written.
- **Room renamed before the push:** the title is the row's; `room_name` in `data` is read when sending.
- **Push order:** Cloud Tasks doesn't promise it, so two quick replies can arrive swapped. The inbox order is right.
- **Firebase not configured:** nothing is queued or sent; inbox rows are still written.
- **A wrong `PUSH_TASK_*` value:** jobs get 401s and retry, so fixing it within the hour still delivers them. The direct fallback doesn't help here, since adding the job worked. `DEPLOYMENT.md` covers how to spot it.
- **Phone switched off:** unchanged. Once Firebase accepts a push, Apple holds it for the phone.

## Cost
One fan-out plus one job per device. Current prices and the free allowance need checking on the Cloud Tasks pricing page before rollout.

## Alternatives considered
- **One queue** is what this uses. Cloud Tasks has no priorities, so a reply queued behind an announcement waits: at 10 at once and roughly 200ms each (an estimate), about 20 seconds per 1,000 devices. If that starts to matter, a second queue for announcements is a small change.
- **One job per notification, all devices inside:** fewer jobs, but a retry would push again to devices that had already worked.
- **The request adds the device jobs itself:** no fan-out step, but a reader would wait on one call per device, and QA saw a reader with 25.
- **Text in the job:** saves a query, but copies private comments into the queue and could push something already read.
- **Pub/Sub:** built for several consumers of one event. There's one here, and Cloud Tasks gives per-job names, deadlines and concurrency directly.
- **Kafka:** needs a broker and an always-on consumer, for one producer and one consumer.
- **A Postgres table polled by a worker:** no new Google service, but Cloud Run has nothing always running to poll it.
- **CPU always allocated on Cloud Run:** fixes the lost announcements, but not the waiting or the missing retries.
