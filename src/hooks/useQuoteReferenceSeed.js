import { useEffect, useMemo, useState } from "react";
import { dbGetNextQuoteReference } from "../db/queries.ts";

export function useQuoteReferenceSeed(series = {}, regionCode = "") {
	const [quoteReferenceSeed, setQuoteReferenceSeed] = useState("");

	useEffect(() => {
		let alive = true;
		async function loadSeed() {
			try {
				const nextRef = await dbGetNextQuoteReference(series || {}, regionCode || "");
				if (!alive) return;
				setQuoteReferenceSeed(String(nextRef || "").trim());
			} catch (error) {
				console.warn("[useQuoteReferenceSeed] Failed to load saved quote refs", error);
			}
		}

		void loadSeed();

		return () => {
			alive = false;
		};
	}, [regionCode, series]);

	return useMemo(() => quoteReferenceSeed, [quoteReferenceSeed]);
}
