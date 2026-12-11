/** Nivået i seriesystemet med ord. Seriens navn har skiftet, nivået har ikke. */
export const tierName = (tier: number) => (tier === 1 ? "Øverste nivå" : `Nivå ${tier}`);
