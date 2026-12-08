# Vyapai AI dashboard design rules

Use React and TypeScript with **Radix Primitives** for keyboard-operable selections and progress, **Recharts** for visualizations, **Lucide React** for action icons, and **Framer Motion** for short transitions that respect reduced motion. Keep the styling in the app’s Tailwind-enabled global styles and dashboard CSS.

- Give each widget one job and a different layout. The wallet leads with a large rupee figure, a ring, and a short invoice ledger. The planner uses a week grid and a day summary. Lead analysis uses a chart and a week selector. Follow-ups use a timeline with action buttons.
- Keep the sidebar charcoal and give gradients a purpose. Use plum for money, lime for the schedule, and lilac for lead analysis. Reserve the peach accent for actions. Show selection through contrast, text, and control state.
- Bind the wallet to posted invoice and payment records. Show the collection rate only when invoices exist. Allow users to drill into a bill or filter balances without changing the headline total.
- Count opportunities as inquiries using their recorded creation date. Show the current won share, the 30% goal, and the weighted average. Leave missing conversion periods blank. Offer a keyboard-operable way to inspect a week.
- Drive calendar dots and day details from scheduled or completed follow-ups. Show empty, busy, and failed states where actions can return them. Every visible control should filter, navigate, edit, or confirm something.
- Keep the Hindi switch visible. Preserve Hindi, Hinglish, and English WhatsApp drafts. Sample workspaces copy replies, while live workspaces can open the prefilled WhatsApp message for manual sending. Keep ₹ amounts in Indian formatting.
- Stack modules on narrow screens and keep controls reachable by keyboard and touch. Use supplied references for hierarchy, contrast, and spacing only.
