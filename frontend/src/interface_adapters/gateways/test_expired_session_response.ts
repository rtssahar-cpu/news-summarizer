/** ログイン画面への転送を、たどらずに受け取ったときの応答（`new Response` では作れないため種類だけ差し替える） */
export const createLoginRedirectResponse = (): Response =>
	Object.defineProperty(Response.error(), "type", { value: "opaqueredirect" });
