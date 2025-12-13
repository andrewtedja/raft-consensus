/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
	preset: "ts-jest",
	testEnvironment: "node",
	roots: ["<rootDir>/src"],
	testMatch: ["**/__tests__/**/*.test.ts"],
	collectCoverageFrom: [
		"src/**/*.ts",
		"!src/**/*.d.ts",
		"!src/proto/**",
		"!src/client/**",
		"!src/tests/**",
	],
	coverageDirectory: "coverage",
	verbose: true,
	testTimeout: 10000,
};
