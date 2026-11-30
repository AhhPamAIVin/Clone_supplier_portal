export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Supplier Portal API",
    version: "1.0.0",
    description: "API dành cho cổng làm việc với nhà cung cấp.",
  },
  servers: [{ url: "/", description: "Supplier Portal" }],
  tags: [
    { name: "Authentication" },
    { name: "Approvals" },
    { name: "Users" },
    { name: "Vendors" },
    { name: "Tickets" },
    { name: "Administration" },
  ],
  components: {
    securitySchemes: {
      apiKey: {
        type: "apiKey",
        in: "header",
        name: "x-api-key",
        description: "API key trong biến môi trường API_KEY.",
      },
    },
    schemas: {
      Error: {
        type: "object",
        properties: {
          error: { type: "string" },
        },
      },
      LoginRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", format: "password" },
        },
      },
    },
  },
  security: [{ apiKey: [] }],
  paths: {
    "/api/health": {
      get: { tags: ["Administration"], summary: "Kiểm tra trạng thái ứng dụng", security: [], responses: { "200": { description: "Ứng dụng và kho lưu trữ hoạt động" }, "503": { description: "Kho lưu trữ không khả dụng" } } },
    },
    "/api/auth/login": {
      post: {
        tags: ["Authentication"], summary: "Đăng nhập", security: [],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/LoginRequest" } } } },
        responses: { "200": { description: "Đăng nhập thành công" }, "400": { description: "Thiếu thông tin" }, "401": { description: "Sai thông tin đăng nhập" }, "429": { description: "Tài khoản tạm khóa" } },
      },
    },
    "/api/auth/logout": { post: { tags: ["Authentication"], summary: "Đăng xuất", responses: { "200": { description: "Đăng xuất thành công" } } } },
    "/api/auth/me": { get: { tags: ["Authentication"], summary: "Thông tin phiên hiện tại", responses: { "200": { description: "Thông tin người dùng" }, "401": { description: "Chưa đăng nhập" } } } },
    "/api/auth/reset": {
      post: { tags: ["Authentication"], summary: "Đặt lại mật khẩu bằng token", security: [], requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { token: { type: "string" }, password: { type: "string" } } } } } }, responses: { "200": { description: "Đặt lại thành công" }, "400": { description: "Token hoặc mật khẩu không hợp lệ" } } },
    },
    "/api/approvals": {
      get: { tags: ["Approvals"], summary: "Danh sách yêu cầu phê duyệt", parameters: [
        { name: "scope", in: "query", schema: { type: "string", enum: ["todo", "mine", "all"] } },
        { name: "status", in: "query", schema: { type: "string", enum: ["PENDING", "APPROVED", "REJECTED"] } },
        { name: "company", in: "query", schema: { type: "string" } }, { name: "type", in: "query", schema: { type: "string" } },
        { name: "vendor", in: "query", schema: { type: "string" } }, { name: "q", in: "query", schema: { type: "string" } },
        { name: "issues", in: "query", schema: { type: "integer", enum: [1] } },
      ], responses: { "200": { description: "Danh sách yêu cầu" } } },
      post: { tags: ["Approvals"], summary: "Tạo yêu cầu phê duyệt", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["companyCode", "type", "title", "approvers"], properties: { companyCode: { type: "string" }, type: { type: "string" }, title: { type: "string" }, reference: { type: "string" }, amount: { type: "number" }, note: { type: "string" }, vendorCode: { type: "string" }, approvers: { type: "array", items: { type: "string" } }, items: { type: "array", items: { type: "object", properties: { name: { type: "string" }, quantity: { type: "number" }, unit: { type: "string" }, unitPrice: { type: "number" } } } } } } } } }, responses: { "200": { description: "Yêu cầu đã tạo" }, "400": { description: "Dữ liệu không hợp lệ" }, "403": { description: "Không có quyền" } } },
    },
    "/api/approvals/{id}": {
      get: { tags: ["Approvals"], summary: "Chi tiết yêu cầu", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Chi tiết yêu cầu" }, "404": { description: "Không tìm thấy" } } },
    },
    "/api/approvals/{id}/decision": {
      post: { tags: ["Approvals"], summary: "Phê duyệt hoặc từ chối", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["decision"], properties: { decision: { type: "string", enum: ["APPROVED", "REJECTED"] }, comment: { type: "string" } } } } } }, responses: { "200": { description: "Đã ghi nhận quyết định" } } },
    },
    "/api/approvals/{id}/approver": {
      patch: { tags: ["Approvals"], summary: "Đổi người phê duyệt", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["step", "approverId"], properties: { step: { type: "integer" }, approverId: { type: "string" } } } } } }, responses: { "200": { description: "Đã đổi người phê duyệt" } } },
    },
    "/api/users": {
      get: { tags: ["Users"], summary: "Danh sách tài khoản", parameters: [
        { name: "q", in: "query", schema: { type: "string" } }, { name: "company", in: "query", schema: { type: "string" } },
        { name: "vendor", in: "query", schema: { type: "string" } }, { name: "type", in: "query", schema: { type: "string", enum: ["CBNV", "NCC", "NV"] } },
        { name: "role", in: "query", schema: { type: "string" } }, { name: "noRole", in: "query", schema: { type: "integer", enum: [1] } },
      ], responses: { "200": { description: "Danh sách tài khoản" } } },
      post: { tags: ["Users"], summary: "Tạo tài khoản", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["email", "name", "accountType"], properties: { email: { type: "string" }, name: { type: "string" }, accountType: { type: "string", enum: ["CBNV", "NV"] }, companyCode: { type: "string" }, vendorCode: { type: "string" }, title: { type: "string" }, department: { type: "string" }, phone: { type: "string" }, roles: { type: "array", items: { type: "string" } }, categories: { type: "array", items: { type: "string" } }, managerId: { type: "string" }, temporaryPassword: { type: "string" } } } } } }, responses: { "200": { description: "Tài khoản đã tạo" }, "409": { description: "Email đã tồn tại" } } },
    },
    "/api/users/{id}": {
      get: { tags: ["Users"], summary: "Chi tiết tài khoản", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Chi tiết tài khoản" } } },
      patch: { tags: ["Users"], summary: "Cập nhật tài khoản", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: { content: { "application/json": { schema: { type: "object" } } } }, responses: { "200": { description: "Đã cập nhật" } } },
      delete: { tags: ["Users"], summary: "Xóa tài khoản", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Đã xóa" } } },
    },
    "/api/users/{id}/reset-password": {
      post: { tags: ["Users"], summary: "Đặt lại mật khẩu về mặc định (test123) hoặc về temporaryPassword", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Đã đặt lại mật khẩu" } } },
    },
    "/api/vendors": {
      get: { tags: ["Vendors"], summary: "Danh sách nhà cung cấp", parameters: [
        { name: "q", in: "query", schema: { type: "string" } }, { name: "mst", in: "query", schema: { type: "string" } },
        { name: "code", in: "query", schema: { type: "string" } }, { name: "company", in: "query", schema: { type: "string" } },
        { name: "category", in: "query", schema: { type: "string" } },
      ], responses: { "200": { description: "Danh sách nhà cung cấp" } } },
    },
    "/api/vendors/{code}/provision": {
      post: { tags: ["Vendors"], summary: "Cấp tài khoản admin NCC", parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }], requestBody: { content: { "application/json": { schema: { type: "object" } } } }, responses: { "200": { description: "Tài khoản đã cấp" } } },
    },
    "/api/tickets": {
      get: { tags: ["Tickets"], summary: "Danh sách ticket hỗ trợ", parameters: [
        { name: "status", in: "query", schema: { type: "string" } }, { name: "category", in: "query", schema: { type: "string" } },
        { name: "company", in: "query", schema: { type: "string" } }, { name: "q", in: "query", schema: { type: "string" } },
      ], responses: { "200": { description: "Danh sách ticket" } } },
      post: { tags: ["Tickets"], summary: "Tạo ticket hỗ trợ", requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } }, responses: { "200": { description: "Ticket đã tạo" } } },
    },
    "/api/tickets/{id}": {
      get: { tags: ["Tickets"], summary: "Chi tiết ticket", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Chi tiết ticket" } } },
      patch: { tags: ["Tickets"], summary: "Cập nhật ticket", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: { content: { "application/json": { schema: { type: "object" } } } }, responses: { "200": { description: "Đã cập nhật" } } },
    },
    "/api/tickets/meta": { get: { tags: ["Tickets"], summary: "Danh mục trạng thái và loại ticket", responses: { "200": { description: "Metadata ticket" } } } },
    "/api/support-requests": {
      post: { tags: ["Tickets"], summary: "Gửi yêu cầu hỗ trợ", security: [], requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } }, responses: { "200": { description: "Yêu cầu đã gửi" } } },
    },
    "/api/outbox": { get: { tags: ["Administration"], summary: "Danh sách email demo", parameters: [{ name: "to", in: "query", schema: { type: "string" } }], responses: { "200": { description: "Danh sách email" } } } },
    "/api/audit": { get: { tags: ["Administration"], summary: "Nhật ký kiểm toán", responses: { "200": { description: "Danh sách nhật ký" } } } },
    "/api/admin/reset": { post: { tags: ["Administration"], summary: "Reset dữ liệu demo", responses: { "200": { description: "Dữ liệu đã reset" } } } },
    "/api/org": { get: { tags: ["Administration"], summary: "Cơ cấu tổ chức", parameters: [{ name: "company", in: "query", schema: { type: "string" } }], responses: { "200": { description: "Cơ cấu tổ chức" } } } },
    "/api/companies": { get: { tags: ["Administration"], summary: "Danh sách công ty thành viên", responses: { "200": { description: "Danh sách công ty" } } } },
    "/api/roles": { get: { tags: ["Administration"], summary: "Danh mục vai trò", responses: { "200": { description: "Danh sách vai trò" } } } },
    "/api/workflows": { get: { tags: ["Approvals"], summary: "Danh sách luồng phê duyệt", parameters: [{ name: "company", in: "query", schema: { type: "string" } }], responses: { "200": { description: "Danh sách luồng" } } } },
  },
} as const;
