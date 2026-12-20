import { act, renderHook } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { expect, test } from "vitest";
import { createI18n } from "../i18n/create_i18n";
import { useDocumentLanguage } from "./use_document_language";

test("ページの言語・文字の向き・タブの題名を、最初の言語と切り替えた言語に合わせる", async () => {
	const i18n = createI18n("en");
	renderHook(() => useDocumentLanguage(), {
		wrapper: ({ children }) => (
			<I18nextProvider i18n={i18n}>{children}</I18nextProvider>
		),
	});

	expect(document.documentElement.lang).toBe("en");
	expect(document.documentElement.dir).toBe("ltr");
	expect(document.title).toBe("Defense Brief");

	await act(() => i18n.changeLanguage("ja"));

	expect(document.documentElement.lang).toBe("ja");
	expect(document.title).toBe("防衛ブリーフ");

	await act(() => i18n.changeLanguage("he"));

	expect(document.documentElement.lang).toBe("he");
	expect(document.documentElement.dir).toBe("rtl");
	expect(document.title).toBe("תדריך ביטחוני");
});
