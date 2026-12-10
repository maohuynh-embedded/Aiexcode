# Local AI Router (bản thử nghiệm 0.14.7)

**Tiếng Việt** · English: see `README.md`

Extension VS Code kết nối AI local và Claude, **ưu tiên local để tiết kiệm token**.

## Ngôn ngữ
Giao diện (lệnh, menu, cài đặt, thông báo) tự theo ngôn ngữ hiển thị của VS Code: Tiếng Việt hoặc English. Đổi bằng lệnh **Configure Display Language**.
Ngôn ngữ AI trả lời chỉnh ở `localAiRouter.answerLanguage`: `auto` (theo VS Code), `vi`, `en`.

## Lần đầu chạy: AI local
Nếu máy chưa có AI local, extension sẽ báo và panel **AI Router** hiện việc cần làm:
- **Chưa cài gì** → cài **Ollama** (khuyên dùng, ollama.com) hoặc **LM Studio** (lmstudio.ai).
- **Đã cài nhưng chưa chạy** → bấm một lần để bật.
- **Đang chạy nhưng chưa có model** → gợi ý model hợp với RAM máy và tải bằng `ollama pull` trong terminal:

| RAM | Chat / giải thích / refactor | Gợi ý code inline |
|---|---|---|
| < 12 GB | `gemma3:4b` | `qwen2.5-coder:1.5b-base` |
| 12–24 GB | `qwen2.5-coder:7b` | `qwen2.5-coder:1.5b-base` |
| ≥ 24 GB | `qwen3-coder:30b` | `qwen2.5-coder:7b-base` |

Đổi model gợi ý bằng `localAiRouter.setup.suggestedModels`. Lệnh: **AI Router: Cài / bật AI local**.

## Kết nối Claude
Lệnh **AI Router: Đăng nhập Claude** (hoặc biểu tượng tài khoản trên panel) có hai cách:
1. **Đăng nhập bằng trình duyệt**: dùng công cụ `ant` của Anthropic (`ant auth login`). Nếu chưa có, extension cài bằng Homebrew trên Mac, mở terminal và tự nhận khi đăng nhập xong. Không cần copy key.
2. **Dán API key**: tạo tại platform.claude.com → Settings → API Keys (bắt đầu bằng `sk-ant-`). Lưu trong SecretStorage của VS Code (Keychain trên Mac).

Gói claude.ai Pro/Max **không** dùng được cho extension: Claude API cần tài khoản Claude Console có credit (Settings → Billing). Một số gói Max/Team có kèm credit API hằng tháng, nhận tại claude.ai → Settings → Billing.

## Gợi ý code inline
Khi bạn gõ, model local đề xuất code dạng chữ mờ; bấm **Tab** để nhận. Không bao giờ dùng Claude nên không tốn token.
- Ưu tiên model hỗ trợ FIM (điền vào giữa), ví dụ `qwen2.5-coder:*-base`. Model chỉ chat vẫn dùng được nhưng chậm hơn.
- Thanh trạng thái hiện model đang dùng (`✨ qwen2.5-coder:1.5b-base`); bấm để bật/tắt gợi ý.
- File nhỏ được gửi nguyên, nên gợi ý dùng lại hàm và kiểu test sẵn có. Sau `test("`, `it(`, `{` hoặc `=>`, gợi ý có thể là cả một khối (tối đa 25 dòng).
- Model có chế độ suy nghĩ (Qwen 3.x...) được yêu cầu trả lời thẳng, để không hết độ dài vì suy nghĩ.
- Không thấy gợi ý? Đặt con trỏ tại đó và chạy **AI Router: Kiểm tra gợi ý inline tại con trỏ**: Output → AI Router hiện model, thời gian và câu trả lời gốc.
- Cài đặt: `localAiRouter.inlineSuggest.*` (model, độ trễ, độ dài, `debugLog`).

## Sinh test
Bôi đen một hàm rồi chạy **AI Router: Sinh test** (có trong menu chuột phải). Dùng đúng framework test đang có trong file, và yêu cầu đủ case dương, case âm, case biên và phủ mọi nhánh (xem skill có sẵn **test-case-design**).

## Cách dùng nhanh
- Bôi đen code (hoặc để trống để dùng cả file), bấm **Ctrl+Shift+A** trên macOS (Windows/Linux: Ctrl+Alt+A), chọn tác vụ.
- Hoặc chuột phải trong editor → **AI Router**: Giải thích, Phân tích lỗi, Viết comment, Refactor, Hỏi AI online, Hỏi về các file đang mở.
- **Ctrl+Shift+O** trên macOS (Windows/Linux: Ctrl+Alt+Shift+A): hỏi thẳng Claude.
- **Ctrl+Shift+T** trên macOS (Windows/Linux: Ctrl+Alt+T): sinh test.
- Đổi phím tắt trong Keyboard Shortcuts (Cmd+K Cmd+S), tìm "AI Router".
- Câu trả lời hiện trong khung **Chat** (xem bên dưới).
- Lý do mỗi lần chọn local hay online được ghi ở Output → "AI Router".

## Khung chat

Khung chat giờ nằm ở **thanh bên phải** (secondary side bar), cạnh Chat và Claude Code, có tên cuộc trò chuyện, nút **Lịch sử** (🕘, mở lại các cuộc trò chuyện cũ trong workspace) và **Chat mới** (＋). Ô nhập chứa chip file đính kèm, nút chuyển Tự động / Local / Claude và nút gửi. Nếu chưa thấy, chạy "AI Router: Mở khung chat" (Ctrl+Shift+I) hoặc View > Appearance > Secondary Side Bar.

Bấm biểu tượng **AI Router** ở thanh bên → **Chat** (hoặc **Ctrl+Shift+I** trên macOS, Ctrl+Alt+I trên máy khác). Dùng giống Copilot Chat:
- Gõ câu hỏi; câu trả lời hiện dần với markdown và code. **Dừng** để huỷ.
- Ô 📎 đính kèm file hoặc đoạn code đang chọn. Hội thoại được nhớ cho tới khi bấm **Chat mới**.
- Chế độ: **Tự động** (ưu tiên local, Claude cho tác vụ nâng cao), **Local** (không bao giờ dùng Claude), **Claude** (luôn online).
- Mỗi câu trả lời ghi rõ chạy local hay Claude, model nào, vì sao, thời gian / token / chi phí.
- Các lệnh trong editor (Giải thích, Sinh test, Refactor...) cũng trả lời trong khung chat.

### Áp dụng thay đổi
Mỗi khối code có nút: **✓ Áp dụng**, Copy, Chèn, Thay đoạn chọn, File mới.
**Áp dụng** (khi câu hỏi gắn với một file hoặc đoạn chọn) mở diff giữa code hiện tại và bản của AI; bấm **Chấp nhận** để ghi vào file, hoặc **Bỏ**. Giữ nguyên thụt lề, và đoạn vừa đổi được bôi đen sẵn để Cmd+Z nếu cần.

## Chế độ agent (Chỉ hỏi / Duyệt từng bước / Tự làm)

Nút ở góc trái dưới ô nhập (hoặc **Shift+Tab**) đổi quyền của AI:

- **💬 Chỉ hỏi:** chỉ trả lời, không thay đổi gì (như trước).
- **✋ Duyệt từng bước:** AI làm việc như Claude Code: xem và đọc file, tạo thư mục, ghi và sửa file, chạy lệnh, nhưng hỏi bạn trước mỗi thay đổi hoặc lệnh. Thẻ hỏi có **Cho phép**, **Luôn cho phép trong chat này**, **Xem diff** và **Từ chối**. Đọc file thì không hỏi.
- **⚡ Tự làm:** AI tự làm hết. Lệnh nguy hiểm (`rm -rf`, `sudo`, `git push`, `curl | sh`, publish...) vẫn hỏi.

Mỗi bước hiện thành một thẻ nhỏ (📄 read_file, ✏️ write_file, ▶ run_command...), bấm vào để xem kết quả. Agent chỉ làm việc trong thư mục đang mở, không bao giờ gửi file trong `.aiignore` lên Claude và che các secret tìm thấy.

Agent cần model gọi được tool: model local như qwen3, qwen2.5, llama3.1, gpt-oss (dùng model lớn nhất; chọn model khác bằng `localAiRouter.agent.localModel`), hoặc Claude. Ở chế độ model Tự động, model local được dùng trước; Claude chỉ hỏi bạn một lần mỗi lượt và mỗi bước tính vào ngân sách token.

**Các nút Apply:** khối lệnh shell giờ có nút **▶ Chạy** (chạy trong terminal AI Router sau khi hỏi); khối có tên file phía trên (hoặc trong comment dòng đầu) có nút **✓ Apply → file** để tạo hoặc cập nhật đúng file đó sau khi xem diff; cây thư mục chỉ có Copy. Apply vào file đính kèm sẽ từ chối nếu khác ngôn ngữ.

## Xem lại và hoàn tác thay đổi của AI

- Sau mỗi lượt có sửa file, thẻ **file đã thay đổi** liệt kê từng file kèm `+thêm −bớt`. **Xem lại** mở diff *trước ↔ sau*, trong đó có thể hoàn tác từng đoạn bằng mũi tên ở lề. **Hoàn tác** trả lại một file; **Hoàn tác tất cả** trả lại cả lượt.
- Rê chuột lên tin nhắn của bạn và bấm **↺** để quay lại: cả code và hội thoại, chỉ code, hoặc chỉ hội thoại. Tin nhắn được đưa lại vào ô nhập để bạn sửa. (Lệnh agent đã chạy thì không hoàn tác được.)
- **📋 Lập kế hoạch** (mức quyền thứ tư, Shift+Tab): AI chỉ đọc project và viết kế hoạch có đánh số. Nút bên dưới kế hoạch sẽ thực hiện nó ở chế độ Duyệt từng bước hoặc Tự làm.
- Agent tự lập **danh sách việc** cho các việc nhiều bước, và model biết suy nghĩ hiện phần suy nghĩ trong khối **💭 Đang suy nghĩ** thu gọn.

## Nhắc file, ảnh và lệnh

- **Chat trong tab editor:** nút ⧉ trên đầu khung chat (hoặc "AI Router: Mở chat trong tab editor") chuyển chat sang tab editor rộng; đóng tab để đưa chat về thanh bên.
- **Tải model ngay trong chat:** `/pull qwen3:8b`, hoặc chỉ `/pull` để chọn model hợp với RAM; tiến độ hiện trong chat.
- **Nhắc file bằng @:** gõ `@` để chọn file hoặc thư mục (`@src/` thêm danh sách file của thư mục). File được nhắc sẽ gửi kèm tin nhắn; file trong `.aiignore` chỉ gửi cho AI local. Kéo file từ Explorer vào ô nhập khi giữ **Shift** để thêm dạng `@đường/dẫn`. Bấm vào file được nhắc trong tin nhắn đã gửi để mở.
- **Ảnh:** dán (Cmd/Ctrl+V) hoặc kéo thả ảnh chụp màn hình vào ô nhập (tối đa 5 ảnh, mỗi ảnh 5 MB). Ảnh chỉ gửi cho model đọc được ảnh (model local có vision, hoặc Claude).
- **Đồng hồ context:** `◔ 42%` cạnh nút quyền cho biết context của model đã đầy bao nhiêu ở câu trả lời gần nhất.
- **Tự tóm gọn:** khi lịch sử vượt `localAiRouter.chat.autoCompactTokens` (6000), các lượt cũ được AI local tóm tắt. `/compact [điều cần giữ]` để tóm gọn ngay.
- **Lệnh** (gõ `/` ở đầu): `/init` viết AGENTS.md cho dự án, `/review` review thay đổi git chưa commit, `/compact`, `/clear`, `/model` (chọn hoặc cài model), `/help`.
- **Lệnh riêng:** file Markdown trong `.ai-commands/` (dự án) hoặc `~/.ai-router/commands/` thành lệnh `/tên-file`. Front matter tùy chọn: `description:` và `permission: ask|plan|manual|auto`. `$ARGUMENTS` được thay bằng nội dung gõ sau lệnh.
- **↑ / ↓** khi ô nhập trống để gọi lại tin nhắn trước.

## Dự án lớn với model local

Model local có context nhỏ, nên agent làm giống Aider và SWE-agent:
- **repo_map** đưa cho model danh sách file kèm hàm và số dòng (giống repository map của Aider, dùng regex), **file_outline** làm vậy cho một file. Đọc file lớn mà không ghi dòng thì nhận dàn ý và 60 dòng đầu.
- **Che output cũ**: chỉ 3 kết quả công cụ mới nhất được giữ nguyên; cái cũ hơn thành một dòng ghi chú, che theo lô để Ollama dùng lại được prompt cache. Nghiên cứu “The Complexity Trap” (NeurIPS 2025) cho thấy cách này hiệu quả ngang tóm tắt bằng LLM mà rẻ hơn nhiều.
- Prompt cho model local yêu cầu xem bản đồ trước, đọc theo khoảng dòng, viết sớm; skill **local-context-budget** luôn được thêm vào khi agent chạy local (nếu bạn có skill này).
- **Chi tiết skill khi cần**: thư mục skill có thể có `reference.md` cạnh `SKILL.md`. Nội dung được thêm khi còn ngân sách (`skills.maxTokensLocal`, nay là 2500), phần còn lại agent đọc bằng công cụ `read_skill`.

## Model local nhỏ và đời cũ

- **Lệnh gọi tool in ra thành chữ:** nhiều model local (llama3.1, qwen2.5-coder...) in `{"name": "read_file", "arguments": {...}}` thay vì gọi tool thật, đôi khi sau một câu văn. Agent tìm JSON đó ở bất kỳ đâu trong câu trả lời (JSON trần, khối ```json hoặc `<tool_call>`) và chạy nếu tên có trong danh sách tool. Model không hỗ trợ tool thì được mô tả tool ngay trong prompt (`agent.toolMode`: `auto`, `native`, `text`), nên model local nào cũng chạy được agent.
- **Đường dẫn sai:** khi model rút gọn hoặc làm hỏng đường dẫn (`project/README.md` thay cho `rust_project/project/README.md`, hay đường dẫn tuyệt đối của máy khác), extension dùng file có phần đuôi giống, hoặc đưa danh sách file gần đúng cho agent.
- **Input lớn:** context mặc định của Ollama chỉ vài nghìn token và tự cắt phần dư. Giờ context tăng theo độ dài input (tối đa `local.maxContextTokens`, mặc định 32K, và giới hạn của model). Input vẫn quá lớn thì được đọc từng phần, giữ lại phần câu hỏi cần rồi mới trả lời (`local.splitLargeInput`).
- **Sửa file trúng hơn:** `edit_file` chấp nhận đoạn text model chép không chuẩn: thừa khoảng trắng cuối dòng, mất hoặc sai thụt lề (text mới được thụt lề theo file), chép cả số dòng từ `read_file`, thừa dòng trống. Chỉ dùng khi khớp đúng một chỗ. Không khớp thì agent nhận lại các dòng gần giống nhất kèm số dòng (file nhỏ thì gợi ý viết lại cả file). Khối `<<<<<<< SEARCH / ======= / >>>>>>> REPLACE` kiểu Aider dưới tên file cũng được áp dụng, vì nhiều model code được huấn luyện theo định dạng này.
- **Tự gỡ thay vì dừng:** khi model dùng hết câu trả lời để suy nghĩ hoặc trả về rỗng, nó được hỏi lại không bật suy nghĩ (tối đa 2 lần); câu trả lời bị cắt được viết tiếp; model in code ra thay vì lưu file thì được nhắc ghi file; JSON gọi tool hỏng (Ollama lỗi HTTP 500) thì chuyển sang mô tả tool trong prompt. `write_file` từ chối làm hỏng file (placeholder kiểu "... existing code ...", text suy nghĩ, cắt file lớn còn một phần nhỏ).
- **"Tiếp tục" làm tiếp đúng chỗ dừng:** gõ "tiếp tục" / "continue" ngay sau một lượt agent sẽ dùng lại các tin nhắn của lượt đó; các lượt sau giữ lại bước đã làm và việc chưa xong, nên model không làm lại.
- **Không còn treo:** server local ngừng gửi dữ liệu sẽ báo lỗi sau 5 phút không có byte đầu tiên hoặc 2 phút im lặng, kèm thông báo rõ ràng, và thử lại một lần. Chat, agent và gợi ý inline dùng kích thước context Ollama cố định, nên model không bị nạp lại giữa các yêu cầu.
- **Repo map từ language server:** `repo_map` và `file_outline` dùng symbol của language server khi có (chính xác với macro C, generic Rust, kiểu lồng nhau), không có thì dùng regex.
- **Gợi ý khi gõ giống Continue:** mỗi gợi ý kèm định nghĩa các hàm/kiểu dùng gần con trỏ, chữ ký các file được include/import và code tương tự trong file mở gần đây; dừng đúng chỗ kết thúc khối theo ngôn ngữ; gõ tiếp theo gợi ý thì dùng lại cache, không gọi model (đỡ GPU).
- **Skill theo ngôn ngữ:** thêm `languages: [rust]` và/hoặc `globs: ["**/*.rs"]` vào front matter của skill (đọc cả `applyTo` của Copilot, `globs` của Cursor). Skill đó chỉ được chọn khi file đang mở (hoặc project, nếu đang ở file Markdown/không mở file) đúng ngôn ngữ. Có model embedding thì skill còn được chọn theo nghĩa. `/tên-skill` luôn dùng được.

## Prompt của agent và /audit

Prompt của agent theo các bài học mới về thiết kế agent: quy tắc viết thường, không chữ nhấn mạnh; prompt ngắn cho Claude và 5 bước rõ ràng cho model local nhỏ; tiêu chí "xong" rõ ràng (build và test liên quan pass), chỉ kiểm tra một lần ở cuối; sau mỗi bước model được báo số bước và số phút đã dùng.
`/audit` kiểm tra các file hướng dẫn agent (AGENTS.md, CLAUDE.md, `.ai-skills`, `.claude/skills`, `.ai-commands`...) theo các anti-pattern: chữ nhấn mạnh (IMPORTANT, MUST...), kiểm tra sau mỗi bước, ép dùng sub-agent hoặc khuôn suy luận, ngân sách token quá nhỏ, quy trình dài hơn 10 bước, file luôn gửi kèm quá dài, mô tả skill yếu, thiếu tiêu chí hoàn thành. Chạy ngay trên máy, không cần model; `/audit all` kiểm tra cả skill dùng chung.

## Tìm kiếm theo nghĩa (RAG)

Agent có tool **semantic_search**: tìm vài đoạn code, tài liệu Markdown/text và PDF trả lời đúng câu hỏi, nên model local không phải đọc cả file.
- Chỉ mục được tạo trên máy khi cần lần đầu (hoặc bằng lệnh **AI Router: Tạo chỉ mục tìm kiếm theo nghĩa (RAG)**) và lưu riêng cho từng workspace; chỉ file thay đổi mới được lập chỉ mục lại.
- Tìm kiếm kết hợp: embedding từ server local cộng với từ khóa BM25, gộp bằng reciprocal rank fusion (từ khóa bắt đúng các mã như `SWS_Com_00123` hay mã DTC).
- Model embedding: `ollama pull nomic-embed-text` (tiếng Anh) hoặc `ollama pull bge-m3` / `qwen3-embedding:0.6b` (tiếng Việt và tài liệu trộn), rồi đặt `localAiRouter.rag.embeddingModel`. Không có model thì chỉ tìm theo từ khóa.
- PDF cần `pdftotext` (macOS: `brew install poppler`; Windows: poppler for Windows trong PATH). Kết quả ghi rõ số trang.
- Lệnh **AI Router: Tìm trong project theo nghĩa (RAG)** để tự tìm và nhảy tới kết quả.
- Cài đặt: `rag.enabled`, `rag.embeddingModel`, `rag.include` (glob), `rag.maxFiles`. File trong `.aiignore` không bao giờ được gửi cho Claude.

## Lệnh chạy lâu và MCP server

- Lệnh do agent chạy hiện output **trực tiếp** trong thẻ công cụ, kèm nút **■ Dừng** và **⇲ Chạy nền**. Lệnh chạy lâu hơn `localAiRouter.agent.commandTimeoutSec` (120 giây) được chuyển sang chạy nền thay vì bị tắt. Agent cũng tự chạy nền dev server, watcher, đọc output mới (`command_output`) và dừng chúng (`stop_command`). Các lệnh chạy nền hiện phía trên ô nhập, mỗi lệnh có nút dừng; tất cả dừng khi đóng cửa sổ.
- **MCP server**: agent dùng được công cụ của MCP server khai báo trong `.vscode/mcp.json` (định dạng VS Code), `.mcp.json` (định dạng Claude Code / Cursor) hoặc cài đặt `localAiRouter.mcp.servers`. Hỗ trợ stdio, streamable HTTP và SSE. Mỗi server hỏi một lần trước khi chạy. Công cụ chỉ-đọc chạy không cần hỏi; ở chế độ Lập kế hoạch chỉ có công cụ chỉ-đọc. Gõ `/mcp` hoặc chạy "AI Router: MCP servers" để xem trạng thái, kết nối lại hoặc tạo `.vscode/mcp.json`.
- `localAiRouter.mcp.maxTools` (60) giới hạn số công cụ MCP model thấy: model local nhỏ dễ rối khi danh sách dài.

## Chat của VS Code (chọn model và @router)

AI Router cũng chạy trong khung Chat sẵn có của VS Code (cần VS Code 1.104 trở lên):

- **Chọn model:** ở cuối ô nhập Chat, mở danh sách model và chọn **AI Router (tự động: ưu tiên local)**, một model local, hoặc **Claude qua AI Router**. Nếu chưa thấy, chạy "Chat: Manage Language Models" để bật, hoặc tải lại cửa sổ. Các model này chưa gọi tool nên hiện ở chế độ **Ask**, không hiện ở chế độ Agent.
- **@router:** gõ `@router` trong Chat, kèm `/local`, `/claude`, `/explain`, `/tests`, `/refactor`, `/analyze` hoặc `/comment`. Đính kèm file bằng `#`. Không đính kèm thì dùng file đang mở (đoạn đang chọn hoặc cả file). Câu trả lời có code sẽ có nút **✓ Apply** (xem diff trước) và nút **New file**.
- Theo dõi token, ngân sách, `.aiignore` và skill đều áp dụng ở đây.

## Skill

- **Skill có sẵn:** 90 skill ngắn viết cho model local nhỏ nằm sẵn trong extension (`skills.builtin`, bật mặc định; skill cùng tên trong project hoặc thư mục của bạn được ưu tiên). Ngôn ngữ (C, C++, Rust, Python, TypeScript/JavaScript, Go, Java/Kotlin, C#); tool test (GoogleTest, Unity/CMock/Ceedling, CppUTest, Catch2, pytest, Jest/Vitest, JUnit, xUnit/NUnit, Cantata, VectorCAST, TESSY, LDRA/Parasoft) và thiết kế test case (case âm/dương, hộp đen/hộp trắng, MC/DC); tiêu chuẩn (ISO 26262, ISO 21448 SOTIF, ISO/SAE 21434, IEC 61508, ASPICE 4.0, MISRA C/C++, SEI CERT C, ISO 25010, AUTOSAR, CAN/UDS); quy trình (git, pull request, GitLab, V-model, Scrum, đánh version); nhúng (RTOS, FreeRTOS, Zephyr, J-Link, HardFault), Jira, debug, TDD, thiết kế, kiểm thử bảo mật, PDF, phân tích log và nhiều skill khác. Skill của tool test thương mại chỉ được chọn khi bạn hỏi tới hoặc project đang dùng tool đó (`requires`). Skill là bản tóm tắt, không phải văn bản gốc của tiêu chuẩn. Nguồn và license: `.ai-skills/CREDITS.md`.

Chép các skill bạn đang dùng với Claude, Codex/OpenAI hay ChatGPT vào một thư mục, mọi AI ở đây (local và Claude) đều đọc được.

- **Đặt ở đâu:** thư mục riêng `~/.ai-router/skills` (lệnh "AI Router: Mở thư mục skill" sẽ tạo kèm ví dụ), trong project là `.ai-skills/`, `.claude/skills/`, `.agents/skills/`, và cả `~/.claude/skills`, `~/.codex/skills`.
- **Định dạng:** thư mục có `SKILL.md` (skill của Claude / Codex, phần đầu có `name` và `description`); `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `.cursorrules` (quy tắc project, luôn dùng); hướng dẫn custom GPT của ChatGPT dán vào file `.md` / `.txt` (dòng đầu là mô tả); JSON `{"name", "description", "instructions"}`.
- **Cách dùng:** gõ `/` trong chat để chọn skill, ví dụ `/commit-message`. Nếu không gọi `/tên`, tối đa 2 skill có tên hoặc mô tả khớp câu hỏi sẽ được thêm vào. Câu trả lời hiện các skill đã dùng.
- **Về chuyện "học":** model không được huấn luyện lại. Nội dung skill được gửi kèm mỗi yêu cầu (tối đa 2.500 token cho model local, 6.000 cho Claude, có cache). Sửa file skill thì yêu cầu tiếp theo dùng bản mới.

## Bộ định tuyến chọn AI thế nào
1. File khớp `.aiignore` → **chỉ local**, kể cả khi bạn chọn hỏi online.
2. Bạn chọn "Hỏi AI online" → Claude.
3. Không có AI local nào chạy → Claude.
4. Ngữ cảnh vượt ~75% cửa sổ ngữ cảnh của model local → Claude.
5. Tác vụ trên nhiều file, hoặc refactor lớn hơn `advancedRefactorTokens` → Claude.
6. Còn lại → local. Model local được chọn theo: model coder cho tác vụ code, model lớn hơn thông minh hơn, model quá chậm (<5 tok/s) bị trừ điểm. Có thể ghim một model cố định.
7. Câu trả lời local rỗng, quá ngắn hoặc từ chối → hỏi bạn có muốn chuyển lên Claude không.

## Trước khi gửi lên Claude
- **Quét bí mật**: API key (Anthropic, OpenAI, AWS, GitHub, Google, Slack), private key, JWT, connection string có mật khẩu, `password = "..."`. Bạn chọn: ẩn rồi gửi, dùng local, hoặc huỷ.
- **Nén ngữ cảnh bằng local**: model local chép lại đúng phần liên quan tới câu hỏi (ngữ cảnh > 1500 token). Chỉ dùng bản nén nếu giảm được hơn 20%.
- **Ngân sách**: mặc định 200k token/ngày, 3M token/tháng. Vượt thì hỏi lại; tới 80% thì cảnh báo.
- **Xác nhận** kèm số token và chi phí ước tính (tắt được bằng `confirmOnline`).
- Bật **prompt caching** của Claude: phần đầu prompt lặp lại được tính giá rẻ hơn.

## Năng lực từng model
- Khi quét, extension đọc độ dài ngữ cảnh và khả năng FIM (cần cho autocomplete) qua Ollama `/api/show`. Với LM Studio/llama.cpp/Jan, đoán theo tên model.
- Nút **Đo tốc độ** trên panel đo token/giây của từng model local. Kết quả lưu lại và dùng cho bộ định tuyến.

## Thanh trạng thái
`Local 12 · Claude 3.4k`: số yêu cầu chạy local và token Claude hôm nay. Rê chuột xem chi phí và số tiền ước tính tiết kiệm; bấm để xem bảng ngày/tháng.

## Cài đặt chính
| Setting | Mặc định | Ý nghĩa |
|---|---|---|
| `localAiRouter.answerLanguage` | `auto` | Ngôn ngữ AI trả lời: auto / vi / en |
| `localAiRouter.inlineSuggest.enabled` | `true` | Gợi ý code inline bằng model local |
| `localAiRouter.inlineSuggest.model` | trống | Model cho gợi ý inline (trống = tự chọn) |
| `localAiRouter.localModel` | trống | Ghim model local, ví dụ `ollama-0/qwen3.5:7b` (hoặc bấm biểu tượng ghim trên panel) |
| `localAiRouter.claude.model` | `claude-opus-5-5` | Model Claude cho tác vụ nâng cao |
| `localAiRouter.confirmOnline` | `true` | Hỏi trước mỗi lần gửi Claude |
| `localAiRouter.compress.enabled` | `true` | Nén ngữ cảnh bằng local trước khi gửi |
| `localAiRouter.budget.dailyTokens` / `monthlyTokens` | 200000 / 3000000 | Ngân sách token Claude |
| `localAiRouter.privacy.extraPatterns` | `[]` | Mẫu file chỉ dùng local, thêm ngoài `.aiignore` |
| `localAiRouter.endpoints` | Ollama, LM Studio, llama.cpp, Jan | Server local cần quét |

## .aiignore
Lệnh **AI Router: Tạo / mở file .aiignore** tạo file mẫu ở gốc workspace. Cú pháp giống `.gitignore`. Mặc định luôn chặn `.env*`, `*.pem`, `*.key`, `id_rsa*`, `secrets/`.

## Đưa lên Marketplace

1. Tạo publisher có ID `maohuynh` tại https://marketplace.visualstudio.com/manage (đăng nhập tài khoản Microsoft).
2. Tạo Personal Access Token trên Azure DevOps với quyền **Marketplace (Manage)** (Organization: *All accessible organizations*).
3. Chạy `npx vsce login maohuynh`, dán token, rồi `npm run publish` (tăng `version` trong package.json trước).
4. Tùy chọn, cho người dùng VSCodium / Cursor: đưa cùng file .vsix lên Open VSX bằng `npx ovsx publish local-ai-router-<version>.vsix -p <token>`.

## Build và test
```
npm install
npm test          # 70 test với server giả lập Ollama, LM Studio, Claude
npm run package   # tạo file .vsix
```

### Đo model local (eval)
`eval/` có 23 task nhỏ trên ba project mẫu (C, Python, JavaScript): sửa bug, thêm hàm, đổi tên, tạo module, viết test, sửa trong file lớn và file thụt lề bằng tab. Mỗi task được chấm bằng test ẩn sau khi agent xong.
```
npm run eval -- --model qwen2.5-coder:7b --model llama3.1:8b      # cần Ollama, cc, python3, node
npm run eval -- --model qwen2.5-coder:7b --tasks "c-*,py-low-stock" --repeat 3
npm run eval -- --selftest                                         # kiểm tra task bằng lời giải mẫu
```
Bộ đo dùng đúng prompt, tool, cách đọc lệnh gọi tool dạng chữ, sửa file so khớp mềm và cắt context như extension, rồi ghi `eval/results/eval-<thời gian>.md` và `.json`: tỉ lệ thành công, số bước, số phút, lỗi tool, lần sửa hỏng/so khớp mềm, lệnh tool đọc từ chữ, khối SEARCH/REPLACE và đường dẫn được sửa, theo từng model và task. Tùy chọn: `--ctx 16384`, `--tool-mode auto|native|text`, `--timeout-min 10`, `--url`, `--keep` (giữ thư mục làm việc).

Kết quả trên 0.14.7: gemma4:12b làm đúng 20/23 task, không có lần sửa file nào thất bại.
Chạy thử: mở thư mục trong VS Code, `npm run build`, bấm F5, chọn "VS Code Extension Development".
