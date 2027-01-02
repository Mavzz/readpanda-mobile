# Notification Queue: Tasks

Each task should be small enough to review in one diff. Tick a task when it's
done and `go build ./... && go vet ./... && go test -race ./...` passes. Code is
in `readpanda/packages/api-go`. Until task 7 nothing uses the queue, so each
task can ship on its own.

### Sending
- [ ] 1. `utils/push.go`: `PushMessage.CollapseID` → `apns-collapse-id`, and `IsTemporary(err)` for network errors, timeouts, 429 and 5xx; tests against the stand-in FCM (R2.2, R2.5, R2.6)
- [ ] 2. `notify/deliver.go` and `settings.go`: `loadDeliveries(ids)` returns only rows that are unread, still there and switched on, with the row's current text; `pushToDevices` takes ids and a `push_id` and uses it. Still direct. Existing notify tests keep passing (R1.3, R3.1, R3.2, R3.3, R4.1)

### Queue
- [ ] 3. Config: `PUSH_QUEUE`, `PUSH_TASK_BASE_URL`, `PUSH_TASK_SERVICE_ACCOUNT`; an incomplete set is logged and off; `.env.local.example`; tests (R4.3, R4.4)
- [ ] 4. `internal/pushqueue`: the `Queue` interface, Cloud Tasks client, hashed device job names, "already exists" as success, deadlines; tests against a stand-in server, including that the body holds only ids, token and time (R2.1, R5.3)
- [ ] 5. `notify.FanOut` and `notify.DeliverToDevice`: the one-hour check, skip if no longer wanted or not this reader's device, delete stale devices, temporary vs permanent errors, log lines without tokens (R1.3, R2.1–R2.5, R3.1, R3.2, R5.3, R6.3)
- [ ] 6. `handlers/pushjobs.go` and routes: token check, 404 when not configured, status codes as in `design.md`; `ROUTES.md` (R2.2, R5.1, R5.2)
- [ ] 7. `notify.dispatch`: used by `Send`, `RoomComment` and `ToAllUsersExcept`; 500 ids per job, 1s to add, direct fallback for whatever wasn't added; no goroutine for `NEW_BOOK`; client created in `main.go` with a startup line; update the "Cloud Run throttles CPU" comments (R1.1–R1.4, R4.1–R4.3, R6.3)
- [ ] 8. `internal/server/pushjobs_test.go`, with a fake queue and fake push: a comment answers while Firebase hangs; every type is queued; a retried fan-out doesn't queue a device twice; a failing device retries alone; read, deleted, switched-off and signed-out are skipped; an expired job is dropped; a queue error sends directly and the request still succeeds; `PUSH_QUEUE` empty still runs jobs; no token, a reader's token, and a wrong audience or email get 401 (R1–R5)

### Setup
- [ ] 9. `scripts/setup_push_queue.sh`, re-runnable, with the queue settings from `design.md` (R1.5, R2.2, R6.1)
- [ ] 10. `DEPLOYMENT.md`: setup order, `env.yaml`, switching on and off, checking the queue and logs, troubleshooting (401s, queue growing, permission denied) (R4.4, R6.2)
- [ ] 11. `specs/room-notifications/requirements.md` R5.6: note that this spec replaces it (R1.2)

### Rollout and QA
- [ ] 12. Maintainer: check Cloud Tasks pricing, run the script twice, deploy, switch on as in `design.md` (R1.5, R4.4, R6.1, R6.2)
- [ ] 13. On a phone plus a second account: each push type arrives with the right text and sound, and a tap opens the right place; publish a book with "notify readers" on; compare comment response times in the Cloud Run log before and after; pause the queue, comment, read it in the inbox, resume → no push; pause, comment, resume → push arrives; clear `PUSH_QUEUE` → pushes still arrive directly (R1.2–R1.4, R3.1, R4.3, R4.4)

## Acceptance
<!-- Checked one requirement at a time once every task is done, before the
commit. One line per criterion: "- [x] R1.1 <short> — how it was checked".
A partial or waived one stays unticked with the reason. -->
- [ ] R1.1 Inbox row first
- [ ] R1.2 Request doesn't wait for Firebase
- [ ] R1.3 Every type queued, push unchanged
- [ ] R1.4 Announcement queued before the answer, no leftover goroutine
- [ ] R1.5 At most 10 jobs at once
- [ ] R2.1 Devices retry on their own
- [ ] R2.2 Temporary failures retry, 10s to 5min apart
- [ ] R2.3 Dropped and logged after an hour
- [ ] R2.4 Unregistered device deleted
- [ ] R2.5 Permanent failure logged, not retried
- [ ] R2.6 A repeated push shows once
- [ ] R3.1 Read or deleted → skipped
- [ ] R3.2 Switched off or signed out → skipped
- [ ] R3.3 No locked text revealed
- [ ] R4.1 Queue error → sent directly, 5s at most
- [ ] R4.2 Request never fails because of it
- [ ] R4.3 Not configured → direct, logged at startup
- [ ] R4.4 Switched by environment variable, queued jobs still sent
- [ ] R5.1 Only the tasks account can run jobs
- [ ] R5.2 404 when not configured
- [ ] R5.3 No text in jobs, no tokens in logs
- [ ] R6.1 Re-runnable setup script
- [ ] R6.2 DEPLOYMENT.md
- [ ] R6.3 Log lines

## Notes
<!-- One line per change from design.md: "Task 3: used X instead of Y because …" -->
