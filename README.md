# First Principles

A local, single-player career roguelite. The terminal is an MCP chat client. The optional observer reads the same local save. No cloud account or external API key is needed.

## OpenRouter through Pi

Run `login.command` to sign in through Pi, then `openrouter.command` for the stronger model panel. Credentials are managed by Pi. This mode sends relevant game context and feedback guidance to OpenRouter and uses credit. The local launcher below uses the same campaign and does not need an account. Switch modes by exiting the old terminal session first.

The OpenRouter defaults are GPT-4.1 mini and Gemini 3 Flash Preview with GPT-5.4 joining on disagreement. For a synthetic two-case benchmark use `FP_PROVIDER=openrouter node compare.js`. This also uses credits. A single validation can require many model calls.

## Play on this Mac

Install Node 24 and run `npm ci` from the directory containing this README on first setup. Then double-click **play.command** in Finder or run the following in Terminal.

```sh
./play.command
```

Open [the observer](http://127.0.0.1:4326) while the launcher is running. Use the terminal for all decisions. Type `/exit` to stop. Each committed turn is saved automatically.

The local launcher uses Ollama and the three local models listed below. It starts its own loopback Ollama process on port 11489 if needed. Override FP_PORT, FP_MODEL, FP_VIEW or FP_DATA for a different local setup. If model inference fails, the server refuses that turn. It never silently substitutes canned dialogue.

## Your first timeline

Try “I want to verify a quadratic law for five evenly spaced samples in simulation by 2015. Allow 20 years, standard mode.” The model proposes a tool call. Review the arguments and type **yes** to commit. Ask for a different action if the routing is wrong. Direct slash calls execute immediately.

Write the opening and closing lines yourself. An invalid biography restarts character creation. Standard and easy start in a junior role. In hard mode, apply to Relay Works and give a concrete interview answer. Easy requires a co-founder when you start your company.

- Send `@ada What would you check before trusting a simulation?` for a single exchange. Enter `@ada` to stay in that thread. Return with `@me`. You always speak as yourself. Your avatar and the employee's manager receive the exchange.
- Ask Sol to design a study through the avatar thread with `/investigate {"text":"When do 8 jobs finish on two machines if jobs arrive every 3 ticks and take 5 ticks each?"}`.
- Run `/fit {"project":"Area","observations":[0,1,4,9,16]}`. The model receives three training points. The server checks the remaining samples against two independent calculations.
- Use `/paper {"id":"2"}` to see the full evidence. IDs depend on prior experiments. Use `/inspect` to see yours.
- Try `/career {"action":"advance","months":3}`, then `/study {"project":"New line","units":8,"count":10,"interval":2,"service":5}`. A new project must scale gradually. Your cash rolls back to the last checkpoint and the three months still count.
- Claim a matching milestone with `/submit {"text":"Our five measurements at x=0 through 4 match y=x squared exactly.","ids":["2"],"final":true}`. This ends the campaign if the referee agrees. Leave final false to keep playing.

## Start a company

Earn savings first. For example, advance 14 months, quit, then use `/business {"action":"found","text":"Orbit","amount":5000,"id":"sol"}`. The returned company ID is used for later decisions. Invite Ada with `/business {"action":"invite","company":"c1","id":"ada"}` using your actual ID. Inviting a colleague costs $500 personally. You can also open a group meeting for simulation, analysis or management staff. Committing a shortlist removes everyone else. Interview each selected individual, then hire or dismiss. Resolve other candidates before handing the company to a manager.

A new research trial costs the company $100 plus one month of payroll. Launch a narrowly supported simulation report with `/launch {"company":"c1","text":"Area model report","ids":["3"]}` using a local verified note. A report earns $800 per month for twelve months. Another owned company can cite it alongside a local reproduction. Explicit measurement corrections withdraw dependent notes and stop affected sales. Prior revenue stays earned. Funds, costs and the 20% time buffer are initial game tuning assumptions.

Your skills influence starting pay. Acumen and track record can support a management promotion. Your lifetime clock includes lost timelines. At death or the target year, currency, companies and knowledge reset. A finished victory remains inspectable. Use a separate FP_DATA directory for another save.

## MCP integration and tests

For another MCP host, configure a stdio server with command `node` and argument `/Users/noidier/sliceform/first-principles/server.js`. Start Ollama on port 11489 first or set FP_PORT to an existing local service. The launcher already handles this for the bundled client. The local SQLite save lives in `../.data/first-principles/world.sqlite`. Use a private FP_DATA folder to isolate campaigns. Concurrent writes are version checked.

Run from this directory with Node 24.

```sh
node --test
# With the local model service running and Google Chrome installed
FP_LIVE=1 node --test
```

The NPCs use dedicated Node worker threads and MCP clients connected over MessagePorts. They start on demand. The server rehydrates the last 16 relevant messages for an assignment. The full log persists until rollback. They use the selected Pi model panel and do not work while the game is closed.

## Current scope

This is the first playable loop. Research execution covers parallel queues and quadratic fits. Equipment, wages, company valuations, contracts and lifespans are simplified game rules. The same opening employer and workshop represent all eras. Historical lookup uses the four dated entries in archive.js. It does not browse the web or guarantee the language model never mentions later knowledge. The local referee can misjudge free-form claims. Physical engineering, arbitrary original experiments, general autonomous game creation and independent competing economies are outside this build.

## Pi runtime and mandatory checks

First Principles embeds the Pi coding agent SDK in the MCP process. Run `npm ci` in this directory if reinstalling the Pi dependencies. The bundled chat runs on Pi through the server's `propose` tool. NPCs retain separate MCP clients and threads. Each inference gets an in-memory Pi session reconstructed from its own brief. This keeps rolled-back conversations out of later decisions. The game extension configures the local model request. Filesystem, shell, external extensions and general coding tools are disabled. Pi may propose actions, while the MCP harness validates and commits them.

Every tool checks the save on entry. Before committing, the harness verifies the proposed state and the previous revision, including balances, lifetime time, management authority, reproducible research and dependencies. The MCP process also audits the committed state every 2.5 seconds, without advancing time or using model tokens. It pauses on inconsistent data. The digest catches inconsistent local changes but provides no protection against someone with write access to both tables. The viewer polls every 750 ms, keeps its last good frame on a hold and shows the revision, verification time, skill, acumen and balances. The game must remain open for idle checks.

## Routing and review

The local defaults are qwen2.5:1.5b and llama3.2:1b for independent answers, with qwen2.5:7b for arbitration. Configure FP_VOTERS as a comma-separated list and FP_MODEL as the distinct senior model. Each model must be installed in Ollama. The two lower models see the same evidence separately. Their votes are compared by decision, experiment parameters, shortlist or proposed tool arguments. Different prose answers require both readers to agree on material equivalence. Any dissent or unusable answer escalates. The senior model rechecks the original question independently. A missing or invalid final verdict blocks the action. Agreement is not proof of truth. Deterministic checks remain mandatory.

- `/reviews` shows pending top-tier results and IDs for this OS user. The 30 most recent are listed first. Reviewing an answer is optional.
- `/feedback REVIEW-ID Your comment here` records exactly that comment with the ID, date and task type. The UI identifies shared or private scope. Only send general guidance in shared feedback.
- The owner's local macOS identity writes to the shared project memory.md. Other operating-system accounts write to their own ~/.first-principles/memory.md. The scope follows the operating-system account running MCP. People sharing an account also share its identity. Use different accounts for isolation.
- Later Pi prompts use up to four recent comments per scope and task type. Feedback does not replace evidence, change a prior ruling or automatically grant skills. The game does not publish or sync files between devices. The browser receives review IDs, never the feedback file.


## Deliberation and owner decisions

For a biography or substantive feasibility review, both initial voters give independent opinions. The defendant, accuser and balancer each examine the case. These are separate Pi sessions on the voting models. Every seat then reads the opinions and votes. A split brings in the senior model as an additional voting participant. It cannot overrule others. Each subsequent round includes the prior arguments and each seat's own previous position.

Three inconclusive ballots return a regular player to their last quicksave. Before any save exists the last accepted character step is retained. On the installation owner's account the pending case survives a restart and pauses decisions. Type `/rule ID allow reason` or `/rule ID reject reason` with the displayed ID. The decision and reason are logged in RULINGS.md. Technical checks, payroll and evidence reproduction cannot be waived. Regular dialogue and routing use the lighter comparison process described above. Idle checks use no inference.

## Playback and costs

Open `dev.command` for a separate development campaign on port 4327. Its prepared starter lab begins with Auto and Fast Forward selected. It uses the paid OpenRouter panel. It waits for a token allowance before spending. Keep the Terminal window open. Your normal campaign stays on port 4326.

| Chat command | Behaviour |
|---|---|
| `/reserve N` | Set remaining Auto tokens to N. A positive amount resumes active Auto. Zero pauses it. |
| `/auto` | Run one validated month at a time, including a throughput study every third month if staffed. |
| `/manual` | Stop automation and pause. |
| `/pause` or send a message | Interrupt an automatic turn before commit. Already submitted requests can incur charges. |
| `/resume` | Continue the current mode. |
| `/fast-forward` and `/normal` | Use one or five seconds between tick starts at minimum. Validation is never skipped. |
| `/undo` | Restore the preceding committed turn. |
| `/rewind N` and `/fast-rewind` | Go back N committed turns or up to twelve by default for fast rewind. |
| `/skip-back N` and `/return` | Inspect an earlier turn without changing the live world, then return paused. |
| `/status` | Refresh the timeline, remaining allowance and billing information. |

There is no fixed burst length. Auto stops at a decision, missing funds, a depth failure, an inconclusive review, retirement, a campaign boundary or an insufficient token allowance. It cannot hire, fire, sell assets or decide a disputed ruling for you. It is currently limited to paid work and simulation trials. Rewinding keeps cumulative years, skill, acumen, feedback and billing intact.

Auto reserves a conservative token allowance locally before each model request and returns the unused balance from reported usage. This is not an account-level reservation. Other applications and manual requests may still consume OpenRouter credit. Unreported token usage can leave a conservative hold. Token counts never set dollar prices. The ledger uses OpenRouter's reported usage.cost or the matching generation's total_cost. Unconfirmed requests remain pending, including interrupted requests without a recoverable generation ID. The mean is computed from completed Auto turns only when every request has a confirmed charge. Charges are local to this save since metering was installed. Benchmark calls outside the save are separate.

## Replaying saves and tests

Open `replays.command` for the standalone [library](http://127.0.0.1:4328/archive), or choose **Replays** in a running observer. The library records campaign revisions locally in `../.data/first-principles-replays/replays.sqlite`. Use `/save-replay NAME` in chat to bookmark everything recorded through the current revision. Later rewinds and turns leave that bookmark unchanged. Older recovered test runs are partial snapshots.

The default minimum is five elapsed game years. Elapsed time is the increase in the lifetime clock between the first and last recorded frames, including time lost to rollbacks. Calendar dates can go backwards. Set the minimum and maximum in years or choose **All durations** to see short tests and suite reports. Rank by newest, longest or shortest. Select any dated milestone to jump to it. Use **Play**, step through events or drag the slider. Hover over a purple label, tap it or use Enter to inspect details. Escape closes it.

Playback reads local snapshots and makes no model requests. It does not pause a separate live Auto session. Use `/pause` in Pi chat for that. Replays can contain game chat, biographies and historical finance data. Keep the local archive private.

Run `node suite.js` for a grouped offline test report. The full paid run uses `FP_PROVIDER=openrouter FP_LIVE=1 FP_PAID_TEST=1 node suite.js` with Pi authentication and Chrome. It uses isolated worlds and synthetic inputs. The provider label identifies the suite configuration. Controlled mechanics tests use fixed responses and infrastructure checks appear as result frames. Live tests exercise NPC inference, panel deliberation, interrupted Auto and the full MCP research scenario.
