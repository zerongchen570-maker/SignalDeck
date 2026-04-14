const REFRESH_INTERVAL_MS = 4 * 60 * 60 * 1000;

const statusText = document.querySelector("[data-status-text]");
const updatedAt = document.querySelector("[data-updated-at]");
const nextRefresh = document.querySelector("[data-next-refresh]");
const summaryStrip = document.querySelector("[data-summary-strip]");
const newsRoot = document.querySelector("[data-news-root]");
const refreshButton = document.querySelector("[data-refresh-button]");

refreshButton.addEventListener("click", () => {
  loadNews({ force: true });
});

setInterval(() => {
  loadNews({ force: true });
}, REFRESH_INTERVAL_MS);

loadNews();

async function loadNews({ force = false } = {}) {
  refreshButton.disabled = true;
  refreshButton.textContent = force ? "Refreshing..." : "Loading...";
  setStatus("Refreshing the board...");

  try {
    const response = await fetch(`/api/news${force ? "?force=1" : ""}`, {
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`Request failed with ${response.status}`);
    }

    const data = await response.json();
    render(data);
  } catch (error) {
    setStatus("Unable to refresh right now.");
    newsRoot.innerHTML = `
      <section class="section-block">
        <div class="section-heading">
          <p class="section-kicker">Refresh error</p>
          <h2>The board could not fetch the latest headlines.</h2>
          <p>${escapeHtml(error.message)}</p>
        </div>
      </section>
    `;
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = "Refresh now";
  }
}

function render(data) {
  const { dailyImportant, aiGeneral, civilEngineeringAi, companies } =
    data.sections;
  const totalCompanyStories = companies.companies.reduce(
    (total, company) => total + company.items.length,
    0,
  );

  summaryStrip.innerHTML = [
    renderSummaryMetric("Daily essentials", dailyImportant.items.length),
    renderSummaryMetric("General AI", aiGeneral.items.length),
    renderSummaryMetric("Civil engineering AI", civilEngineeringAi.items.length),
    renderSummaryMetric("Tracked companies", totalCompanyStories),
  ].join("");

  newsRoot.innerHTML = `
    <section class="section-block section-block-primary">
      <div class="section-heading">
        <p class="section-kicker">Priority stream</p>
        <h2>${escapeHtml(dailyImportant.title)}</h2>
        <p>${escapeHtml(dailyImportant.description)}</p>
      </div>
      ${renderStoryList(dailyImportant.items)}
    </section>

    <section class="section-grid">
      <section class="section-block">
        <div class="section-heading">
          <p class="section-kicker">Market + model watch</p>
          <h2>${escapeHtml(aiGeneral.title)}</h2>
          <p>${escapeHtml(aiGeneral.description)}</p>
        </div>
        ${renderStoryList(aiGeneral.items)}
      </section>

      <section class="section-block">
        <div class="section-heading">
          <p class="section-kicker">Built environment</p>
          <h2>${escapeHtml(civilEngineeringAi.title)}</h2>
          <p>${escapeHtml(civilEngineeringAi.description)}</p>
        </div>
        ${renderStoryList(civilEngineeringAi.items)}
      </section>
    </section>

    <section class="section-block">
      <div class="section-heading">
        <p class="section-kicker">Your watchlist</p>
        <h2>${escapeHtml(companies.title)}</h2>
        <p>${escapeHtml(companies.description)}</p>
      </div>
      <div class="company-grid">
        ${companies.companies
          .map((company) => renderCompanyColumn(company))
          .join("")}
      </div>
    </section>
  `;

  setStatus(
    data.stale
      ? "Showing cached briefing while feeds recover."
      : "Live briefing ready.",
  );
  updatedAt.textContent = formatDateTime(data.fetchedAt);
  nextRefresh.textContent = formatRelative(data.cacheExpiresAt);
}

function renderSummaryMetric(label, count) {
  return `
    <article class="summary-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${count}</strong>
    </article>
  `;
}

function renderStoryList(items) {
  if (!items.length) {
    return `<p class="empty-state">No stories matched this section yet.</p>`;
  }

  return `
    <ol class="story-list">
      ${items.map((item) => renderStory(item)).join("")}
    </ol>
  `;
}

function renderStory(item) {
  return `
    <li class="story-row">
      <div class="story-meta">
        <span>${escapeHtml(item.source || item.feed)}</span>
        <span>${escapeHtml(item.feed)}</span>
        <span>${escapeHtml(formatPublished(item.publishedAt))}</span>
      </div>
      <a class="story-link" href="${escapeAttribute(item.link)}" target="_blank" rel="noreferrer">
        ${escapeHtml(item.title)}
      </a>
    </li>
  `;
}

function renderCompanyColumn(company) {
  return `
    <section class="company-column">
      <header class="company-header">
        <h3>${escapeHtml(company.name)}</h3>
        <p>${company.items.length} tracked stories</p>
      </header>
      ${renderStoryList(company.items)}
    </section>
  `;
}

function formatPublished(value) {
  if (!value) {
    return "Latest";
  }

  const deltaHours = (Date.now() - new Date(value).getTime()) / 3600000;
  if (deltaHours < 24) {
    return `${Math.max(1, Math.round(deltaHours))}h ago`;
  }

  const deltaDays = Math.round(deltaHours / 24);
  return `${deltaDays}d ago`;
}

function formatDateTime(value) {
  if (!value) {
    return "Unavailable";
  }

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatRelative(value) {
  if (!value) {
    return "In 4 hours";
  }

  const milliseconds = new Date(value).getTime() - Date.now();
  const hours = Math.max(0, Math.round(milliseconds / 3600000));
  return hours <= 1 ? "Within 1 hour" : `In ${hours} hours`;
}

function setStatus(message) {
  statusText.textContent = message;
}

function escapeHtml(value = "") {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value = "") {
  return escapeHtml(value);
}
