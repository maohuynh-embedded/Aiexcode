# Kế hoạch: Local AI Router cho VS Code

Mục tiêu: kết nối các AI đang dùng (local: Qwen 3.5, Gemma qua Ollama/LM Studio...; online: Claude), ưu tiên local để tiết kiệm token. Dùng thử cá nhân trước, sau đó đưa lên Marketplace.

## Bước 1: Khung extension và tự tìm AI trong máy (XONG, v0.1.0)
- Quét Ollama (11434), LM Studio (1234), llama.cpp (8080), Jan (1337), liệt kê model.
- Lưu API key Claude bằng SecretStorage.
- Panel danh sách AI và nút test từng model.

## Bước 2: Lớp kết nối chung và bộ định tuyến ưu tiên local (XONG, v0.2.0)
- Luôn dùng local: phân tích text, gợi ý hàm theo ngôn ngữ, phân tích vấn đề, yêu cầu có sẵn (giải thích code, viết comment, đặt tên).
- Chỉ gọi Claude cho tác vụ nâng cao:
  1. Người dùng chọn lệnh "Hỏi AI online".
  2. Tác vụ nhiều file hoặc ngữ cảnh vượt khả năng model local.
  3. Local lỗi hoặc trả lời kém: hỏi người dùng trước khi chuyển lên Claude.
- Thanh trạng thái: token Claude đã dùng, số yêu cầu local đã xử lý thay online.
- Thêm từ bản so sánh: streaming + nút dừng, đo năng lực model (ngữ cảnh, FIM, tốc độ), local nén ngữ cảnh trước khi gửi Claude, ngân sách token, .aiignore + quét bí mật, prompt caching.

## Bước 3: Ba tính năng chính
- Gợi ý code inline (autocomplete).
- Bôi đen để sửa/refactor, xem diff trước khi áp dụng.
- Panel phân tích text/code.

## Bước 4: Dùng thử cá nhân rồi chuẩn bị Marketplace
- Cài bằng .vsix, log lý do chọn AI, chỉnh luật định tuyến.
- README, icon, publish.

## Song ngữ / Bilingual (v0.3.0)
- Giao diện, lệnh, cài đặt: English mặc định, Tiếng Việt theo ngôn ngữ VS Code.
- AI trả lời theo `localAiRouter.answerLanguage` (auto / en / vi).
- README.md (English) và README.vi.md (Tiếng Việt).

## v0.4.0
- Đăng nhập Claude bằng trình duyệt (ant auth login) hoặc dán API key / Claude sign-in via browser or API key.
- Gợi ý code inline bằng model local (FIM) / Inline code suggestions from a local model.
- Phát hiện máy chưa có AI local, gợi ý cài Ollama/LM Studio và tải model theo RAM / Local AI setup guidance.
- Còn lại của bước 3: refactor có xem diff, panel phân tích.

## v0.5.0
- Khung chat ở thanh bên giống Copilot Chat: streaming markdown, chế độ Tự động/Local/Claude, nhớ hội thoại / Sidebar chat.
- Nút Áp dụng: xem diff rồi Chấp nhận/Bỏ, ghi thẳng vào file / Apply with diff preview.

## v0.6.0
- Skill dùng chung: đọc SKILL.md (Claude/Codex), AGENTS.md/CLAUDE.md/copilot-instructions, hướng dẫn GPT (.md/.txt/.json).
- Chọn skill bằng /tên trong chat (có gợi ý), hoặc tự chọn theo mô tả; hiện skill đã dùng trên câu trả lời.
- Panel hiện số skill; lệnh Xem / Mở thư mục / Tải lại skill.

## v0.7.0
- Tích hợp Chat của VS Code: model "AI Router" trong danh sách chọn model (chế độ Ask), và @router với /local, /claude, /explain, /tests, /refactor, /analyze, /comment; nút Apply (diff) và New file.
- Sửa lỗi "command 'localAiRouter.chat.focus' not found": mở side bar AI Router rồi thử lại, nếu vẫn lỗi thì gợi ý tải lại cửa sổ.
- Yêu cầu VS Code 1.104 trở lên.
- Việc tiếp theo có thể làm: gọi tool để dùng được ở chế độ Agent.

## v0.8.0
- Khung chat chuyển sang thanh bên phải, giao diện giống Claude Code: tên cuộc trò chuyện, Lịch sử, Chat mới, ô nhập bo tròn có chip file, chế độ và nút gửi.
- Lưu cuộc trò chuyện theo workspace (tối đa 30), mở lại từ Lịch sử.

## v0.9.0
- Chế độ agent giống Claude Code: Chỉ hỏi / Duyệt từng bước / Tự làm (Shift+Tab). Tool: list_dir, read_file, search_text, write_file, edit_file, make_dir, run_command.
- Gọi tool cho Ollama, LM Studio/llama.cpp (OpenAI-compatible) và Claude (adaptive thinking, eager input streaming).
- Sửa lỗi Apply ghi đè nhầm: khối shell có nút Chạy, khối có tên file thì tạo đúng file, khác ngôn ngữ thì từ chối.

## v0.10.0 (nhóm 1 và 2)
- Checkpoint theo lượt: thẻ file đã thay đổi (+/−), Xem lại (diff, hoàn tác từng đoạn), Hoàn tác file / cả lượt, ↺ quay lại code và/hoặc hội thoại.
- Plan mode, danh sách việc (todo_write), khối Thinking (Ollama, LM Studio/llama.cpp, Claude summarized thinking).

## v0.11.0 (nhóm 3)
- @file / @folder trong chat (gợi ý khi gõ @, kéo thả từ Explorer với Shift), file .aiignore chỉ gửi AI local.
- Dán / kéo thả ảnh, chỉ gửi cho model có vision (Ollama, LM Studio/llama.cpp, Claude).
- Đồng hồ % context, tự tóm gọn lịch sử dài (chat.autoCompactTokens) và /compact.
- Lệnh /: /init (viết AGENTS.md), /review (git diff), /compact, /clear, /model, /help, lệnh riêng trong .ai-commands/ và ~/.ai-router/commands/.
- ↑ / ↓ gọi lại tin nhắn trước.

## v0.11.1
- Sửa lỗi agent "fetch failed" khi model local lớn cần hơn 5 phút trước khi trả lời (context dài): gọi AI local qua node:http, không còn giới hạn thời gian của fetch.
- Thông báo lỗi kết nối rõ hơn (server không chạy / bị ngắt, có thể do hết bộ nhớ) và tự thử lại một lần.

## v0.12.0 (nhóm 4)
- Output lệnh của agent hiện trực tiếp, nút Dừng / Chạy nền; lệnh quá thời gian chuyển sang chạy nền; công cụ command_output, stop_command; danh sách lệnh chạy nền trên ô nhập.
- MCP server (stdio, streamable HTTP, SSE) từ .vscode/mcp.json, .mcp.json, localAiRouter.mcp.servers; hỏi một lần trước khi chạy; công cụ chỉ-đọc không cần hỏi; /mcp.
- Sửa bộ chọn skill chỉ đọc 60 ký tự đầu của mô tả; giới hạn đọc file và context cho model local.
- Bộ 33 skill trong .ai-skills/ (lập trình, nhúng, ô tô / ISO, PDF, thiết kế).

## v0.13.0 (nhóm 5)
- Chat trong tab editor (nút ⧉), đóng tab thì chat về lại thanh bên.
- /pull tải model Ollama ngay trong chat có tiến độ; /model có mục tải model.
- Lịch sử ↑ / ↓ (từ 0.11.0).
- Chuẩn bị Marketplace: icon PNG, repository, keywords, CHANGELOG, hướng dẫn publish (Mao tự publish bằng tài khoản của mình).

## v0.14.0
- Agent local giữ context nhỏ: repo_map, file_outline, che output cũ theo lô (SWE-agent / NeurIPS 2025), đọc file lớn theo dàn ý, output lệnh ngắn.
- Skill 2 tầng: SKILL.md ngắn + reference.md chi tiết, công cụ read_skill; ngân sách skill local 2500 token.
- Skill unit-test-framework mới, reference chi tiết cho 12 skill.
