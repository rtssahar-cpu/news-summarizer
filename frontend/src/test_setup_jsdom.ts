import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Vitest の globals を使わないため、Testing Library の自動の片付けが働かない。テストごとに描画を片付ける
afterEach(() => {
	cleanup();
});
