# Data Analysis with Python

This project demonstrates essential data analysis skills using Python and its most popular libraries. It is designed for educational and professional purposes, focusing on practical data cleaning, manipulation, and visualization.

## Capabilities
- Data cleaning with Pandas
- DataFrame manipulation
- Visualization with Matplotlib and Seaborn

## Suggested Projects
- **COVID-19 Dataset Analysis**: Explore infection curves, mortality rates, and trends using real-world COVID-19 data.
- **Movie Data Analysis**: Analyze and visualize data from IMDb or TMDB to discover trends in ratings, genres, and popularity.
- **Statistical Study of Consumer Habits**: Perform statistical analysis on consumer behavior datasets (e.g., from Kaggle) to uncover patterns and insights.

---

Perfect for learning, teaching, and demonstrating data analysis concepts in Python. Adapt and expand these projects to fit your own datasets and research questions.

## Security model and decisions

This is a static, educational showcase of data-analysis projects; the charts
use sample data in the browser and do not upload files or submit data. D3.js is
loaded from the exact `7.9.0` CDN artifact with an SRI hash rather than the
mutable `d3.v7` alias. A meta CSP allows that pinned script and same-origin
assets only. External links opened in a new tab use
`rel="noopener noreferrer"`.

The page uses a CDN instead of adding a JavaScript package/build pipeline; a
locally bundled copy would remove the runtime CDN dependency but would add
maintenance and build tooling to this small static exercise. No user-provided
HTML or CSV export is currently processed. The charts are illustrative, not
verified research results; external links may change and remote providers can
observe visits.

## Verification

Open `index.html` in a browser and run the static security regression check:

```bash
python -m unittest discover -s tests -v
```

The three security tests inspect HTML markup and security attributes only. They
do not test chart rendering, user interaction, keyboard behavior, or CSP
enforcement in a browser.
