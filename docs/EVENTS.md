# GameEdu realtime events

Socket.IO uses the same server as the REST API (`VITE_API_URL`). Authenticate the
connection with `io(API_URL, { auth: { token } })`; use a guru token for host events
and a student token for player events. Event acknowledgements and errors use the
`{ data, pesan }` response format. Errors are also emitted as `game:error`.

## Event flow

1. A student emits `room:join` with `{ "kodeRoom": "482913" }`. A connected student
   token is required. The server verifies that the student belongs to the session's
   class and registers them as a participant.
2. The teacher/smartboard emits `game:start` with `{ "sesiId": 1 }`. The server starts
   the next attempt for a completed session, or resumes the active attempt when a host
   reconnects. Responses include `percobaanId` and `percobaanKe`.
3. The server emits `question:show` to the room with the current question, options,
   and `durasiSisaDetik`; correct answers and explanations are omitted.
4. A student emits `answer:submit` with
   `{ "kodeRoom": "482913", "soalId": 1, "opsi": "B" }`. A client-supplied `waktuMs`
   is ignored. The server measures elapsed time and enforces the question deadline
   before calculating points and broadcasting `answer:count`. Duplicate answers in
   the current attempt are rejected. After every participant who joined the session has answered, the server
   reveals the results and advances automatically after two seconds. If time expires
   first, the server reveals submitted answers and advances in the same way.
5. The host may emit `answer:reveal` with `{ "sesiId": 1, "soalId": 1 }` to reveal
   results early. The host receives `answer:revealed` (the key and explanation), each
   connected student who answered receives their own `answer:result`, and the server
   broadcasts `leaderboard:update`.
6. The host may emit `question:next` with `{ "sesiId": 1 }` to skip ahead manually.
   The next `question:show` is broadcast without the answer key. Advancing past the
   final question ends the session.
7. The host may also emit `game:end` with `{ "sesiId": 1 }` to stop early.

## Rebut Sawah

For sessions using the `rebut_sawah` template, the server creates a 5 × 5 board when
the game starts and emits `sawah:update`. A joined student may emit
`sawah:pick` with `{ "sesiId": 1, "kodeRoom": "482913", "baris": 2, "kolom": 3 }`.
The server validates the participant and unclaimed plot, then updates its ownership
and team score before broadcasting the new board and leaderboard.

## Event reference

| Event | Direction | Payload / purpose |
|---|---|---|
| `room:join` | student → server | Join a room using its six-digit code |
| `room:player-joined` | server → host | Participant name and team |
| `game:start` | host → server | Start or resume a session attempt |
| `question:show` | server → room | Current question, attempt number, and safe options only |
| `answer:submit` | student → server | Selected option; elapsed time is measured by server |
| `answer:count` | server → room | Number of received answers |
| `answer:reveal` | host → server | Reveal the active question's key |
| `answer:revealed` | server → host | Correct option and explanation |
| `answer:result` | server → student | That student's correctness and score |
| `leaderboard:update` | server → room | Persisted scores in descending order |
| `sawah:pick` | student → server | Claim an unoccupied board plot |
| `sawah:update` | server → room | Current board ownership and turn |
| `question:next` | host → server | Manually skip to the next question |
| `game:end` | host/server → room | End the session and publish final scores |
| `game:error` | server → socket | Standard error envelope and status |
