# YapVibes portfolio

Run `npm run dev:website` from the repository root. See the [website setup guide](../../../../README.md#run-website) for optional live chat configuration.

## Updating the site

- Edit the projects array in `src/features/projects/ProjectGrid.jsx` to change the cards on both the homepage and Projects page.
- Add certifications to `src/features/certifications/certifications.js`. Give each a unique, stable URL-friendly `id`. Leave `earnedOn` empty while studying. Once awarded, add the date in YYYY-MM-DD format and a public credential URL or PDF path in `verificationUrl`.
- The homepage shows up to three earned entries marked `featured: true` in list order. If none are marked, it shows the first three earned entries. Until the first credential is earned, it shows the first exam in progress. Open `/certifications` or type `certs` to see the full list.
- The header uses `public/mountains.svg`. The favicon and footer use the robot and full logo from `apps/stocks/frontend/public/yapvibes_orange.png`.
- Vite copies everything under `public/` to the deployed site. Keep personal documents and unused originals outside this folder.

Run `node --test tests/*.test.js`, `npm run lint` and `npm run build` in this directory to check the website.
