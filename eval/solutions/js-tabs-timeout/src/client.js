// HTTP client defaults (tabs on purpose: matches the upstream style)
export function getDefaults() {
	const base = {
		retries: 2,
		headers: { accept: "application/json" },
	};
	function withTimeout(cfg) {
		return {
			...cfg,
			timeoutMs: 5000,
		};
	}
	return withTimeout(base);
}
