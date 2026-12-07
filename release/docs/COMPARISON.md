# So sánh Local AI Router với các extension AI hiện có (12/2026)

## Các extension so sánh
- **GitHub Copilot** (Auto, Copilot Fusion, BYOK)
- **Continue** (mã nguồn mở, cấu hình model theo vai trò)
- **Cline / Roo Code / Kilo Code** (agent tự làm việc, chọn model thủ công)

## Điểm đã tối ưu / khác biệt của Local AI Router
| Điểm | Local AI Router | Extension khác |
|---|---|---|
| Tự tìm AI local | Quét sẵn Ollama, LM Studio, llama.cpp, Jan, không cần cấu hình | Continue, Cline: tự thêm từng provider/model vào cấu hình. Copilot: cài extension Ollama riêng hoặc thêm Custom Endpoint |
| Định tuyến local/online | Ưu tiên local, chỉ lên Claude khi tác vụ nâng cao, hỏi trước khi tốn token (bước 2) | Copilot Auto/Fusion có định tuyến nhưng quyết định chạy trên cloud, cần tài khoản Copilot, và model local thêm qua BYOK không được Fusion định tuyến. Continue/Cline: người dùng tự chọn model |
| Autocomplete bằng model local | Có trong kế hoạch (bước 3) | Copilot hiện không cho dùng model local cho gợi ý inline |
| Không cần tài khoản | Chỉ cần API key Claude khi dùng online | Copilot cần đăng nhập GitHub cho nhiều tính năng |
| Kiểm soát chi phí | Hỏi xác nhận trước khi gọi Claude, sẽ đếm token | Copilot dùng credit, khó biết trước chi phí từng yêu cầu |

## Điểm chưa tối ưu (bản 0.1.0)
1. Mới xong bước 1: chưa có chat, autocomplete, refactor.
2. Trả lời không streaming: phải chờ trả lời xong mới hiện chữ.
3. Chưa biết khả năng từng model: độ dài ngữ cảnh, có hỗ trợ FIM (cần cho autocomplete) hay không, tốc độ token/giây.
4. Chỉ quét localhost và cổng mặc định; chưa tìm máy khác trong mạng LAN.
5. Chưa đọc ngữ cảnh dự án (index code, embedding), nên AI local chỉ thấy đoạn code đang chọn.
6. Online mới có Claude; chưa có OpenAI, Gemini, OpenRouter.
7. Chưa đăng ký model vào VS Code Language Model API, nên Copilot Chat và extension khác chưa dùng lại được.
8. Chưa có test tự động, retry, log lý do chọn model.

## Gợi ý thêm chức năng (theo thứ tự ưu tiên)
1. **Streaming và nút dừng** cho mọi provider.
2. **Hồ sơ năng lực model**: tự đo token/giây, đọc độ dài ngữ cảnh (Ollama `/api/show`), kiểm tra hỗ trợ FIM. Bộ định tuyến dùng số liệu này, ví dụ tự chọn model coder nhỏ nhất có FIM cho autocomplete.
3. **Local "nén" trước khi gửi Claude**: model local tóm tắt và chọn đúng đoạn code liên quan, rồi mới gửi lên Claude, kèm prompt caching. Đây là cách tiết kiệm token rõ nhất và ít extension làm.
4. **Ngân sách token**: giới hạn theo ngày/tháng, cảnh báo khi gần hết, hiển thị số token và số tiền ước tính đã tiết kiệm nhờ local.
5. **Quy tắc riêng tư**: file `.aiignore` hoặc mẫu glob không bao giờ gửi lên online; quét chuỗi bí mật (API key, mật khẩu) trước khi gửi.
6. **Đăng ký vào Language Model API của VS Code**, để model local xuất hiện trong khung chọn model của Copilot Chat.
7. **Index codebase bằng embedding local** (ví dụ nomic-embed-text qua Ollama) để hỏi đáp trên cả dự án mà không tốn token.
8. **Quản lý model**: giữ model autocomplete luôn nạp sẵn (keep_alive), gợi ý tải model phù hợp với RAM/VRAM của máy.
9. **Tác vụ nhỏ dùng local**: viết commit message, sinh test, giải thích lỗi trong Problems bằng Code Action "AI sửa lỗi".
10. **Chế độ local nháp, Claude duyệt** (tuỳ chọn) cho tác vụ quan trọng.
11. Về sau: hỗ trợ MCP và chế độ agent.

## Nguồn
- https://code.visualstudio.com/docs/agent-customization/model-providers
- https://code.visualstudio.com/docs/agent-customization/automatic-model-selection
- https://github.blog/changelog/2026-10-28-github-copilot-fusion-now-supports-selection-of-local-models/
- https://docs.continue.dev/customize/models
- https://dev.to/pickuma/cline-vs-roo-code-comparing-open-source-agentic-coding-extensions-in-2026-3f1p
