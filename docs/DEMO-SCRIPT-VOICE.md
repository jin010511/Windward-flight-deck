# Demo video — the 1080p cut and the voice to put on it

The recorded video is `demo/windward-demo-1080p.mp4` (1920×1080, 30 fps, 1:26, no audio).
It was recorded from the **deployed** site with `tools/record_demo.py`, which drives the real
page and the real office with a pointer marker and a caption bar.

The challenge requires the entrant's own voice and forbids AI narration, so the file ships silent
with on-screen captions. Record the lines below in your own voice and the audio is laid over the
picture — nothing else about the video changes.

## How to record it

1. On your phone, open a voice recorder. Sit somewhere quiet; the phone's own mic is fine.
2. Put the video on another screen if you have one, or read from the time codes here and keep a
   steady pace. Each block below is one breath group: start it when its time begins.
3. Read **English** — the judges are English speakers and an accent is fine. The Korean line under
   each English one is only there so you know what you are saying.
4. Send the recording back (voice memo file, or a link). The audio gets muxed onto this cut and you
   get the final MP4 to upload to YouTube as **Public**.

If a line comes out long, keep going; small overruns are trimmed in editing, not reshot.

## The lines

| Time | Say (English) | 뜻 (참고) |
| --- | --- | --- |
| 0:06–0:16 | This is Windward Flight Deck: a drone survey operator's website. It's plain HTML, CSS and ES modules — and it publishes its own agent. | 드론 측량 운영자의 웹사이트입니다. HTML·CSS·ES 모듈만으로 만들어졌고, 자기 에이전트를 공개합니다. |
| 0:16–0:30 | The operator's rules live in one module. Pick a zone, and the page checks daylight, wind, gusts, visibility, rain, temperature, battery and ceiling — each one pass, caution or stop, with a reason. | 운영 규칙은 모듈 하나에 있습니다. 구역을 고르면 일광·바람·돌풍·시정·강수·기온·배터리·상한고도를 검사해 통과·주의·중단으로 알려 줍니다. |
| 0:30–0:42 | Filing a clearance is the one thing this site can't take back, so it re-checks first, then gives a code. It stays in this tab — there is no server. | 승인 신청은 되돌릴 수 없어서 다시 검사한 뒤 코드를 발급합니다. 서버 없이 이 탭에만 남습니다. |
| 0:42–0:56 | Same day in the controlled ring: the tower needs a day's notice, so the answer is no-go — and the page names the rule that stopped it. | 같은 날 통제구역은 관제탑 24시간 전 통보가 필요해 불가입니다. 어느 규칙이 막았는지 화면에 나옵니다. |
| 0:56–1:10 | The agent is published as data: a public manifest, a network of two agents, and four site actions the model can call — and nothing else. | 에이전트는 데이터로 공개됩니다. 공개 매니페스트, 에이전트 두 개의 네트워크, 모델이 호출할 수 있는 사이트 액션 네 개가 전부입니다. |
| 1:10–1:26 | The airspace office is a separate agentic website, with its own manifest and network. It answers from its own notices: the pier is closed on Saturday for the market. | 항공청은 별도의 에이전틱 웹사이트입니다. 자기 공지로 답합니다 — 토요일 부두는 시장 때문에 폐쇄입니다. |
| 1:26–1:38 | Every boundary is in the trace: compile, tool calls, action receipts, peer calls. Two sites, one browser, the visitor's own key. Everything here is sample data. | 모든 경계가 추적 패널에 남습니다. 사이트 두 개, 브라우저 하나, 방문자 자신의 키. 데이터는 전부 샘플입니다. |

Total spoken: about 150 words, which sits inside 1:26 at a calm pace.

## What the cut shows, in order

| Time | On screen |
| --- | --- |
| 0:00–0:05 | Title card |
| 0:05–0:16 | The site opens; hero and console |
| 0:16–0:30 | Old Quarry, tomorrow 10:00 → **Go 100**, the rule list, the sample forecast |
| 0:30–0:42 | **Request clearance** → clearance code WC-LC2V, held in the tab |
| 0:42–0:56 | Harbor Approach, today 16:00 → **No-go**, the tower-notice rule highlighted |
| 0:56–1:10 | The public `agent-manifest.json` and the network JSON |
| 1:10–1:26 | The Grayhaven Airspace Office; GH-04 Saturday 12:00 → **CLOSED** (promenade market) |
| 1:26–1:38 | The live trace panel, then the sample-data footer |
| 1:38–1:44 | End card: live site, office, repository |

## Rules this cut respects

- Under two minutes (1:26), browser footage throughout, no third-party trademarks, no music, no AI
  narration.
- The site's assistant is not faked on camera: the video shows the page's own path, which needs no
  model key, and a caption says where the visitor's key goes. No claim is made on screen that a
  model call was recorded.
- Everything shown is the deployed site, `https://jin010511.github.io/Windward-flight-deck/`.
