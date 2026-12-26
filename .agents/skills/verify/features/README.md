# Local shopper journeys

Run Launch and Doctor in [the guide](../SKILL.md). Each command uses the web test engine’s Playwright dependency and a new Chromium context. The page starts at 390 × 844 with reduced motion. Scenario switches reset sample data. Never follow external links.

- [Account and access](account.md)
- [Chat and grocery plan](chat.md)
- [Saved lists](saved.md)
- [In-store shopping](shopping.md)
- [Pantry](pantry.md)

Require a zero exit and the expected visible result after every action. Keep the printed text and screenshots together. Inspect screenshots for clipping, contrast and focus. Compare writes to the sample state as a second check. A fixture change alone does not prove a shopper saw it.
