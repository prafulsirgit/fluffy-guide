/* ==========================================================================
   MeSH Prediction Console - Main Script (Vanilla JS)
   ========================================================================== */

const PREDICT_URL = 'https://darya04-model-prediction2.hf.space/predict';
const EFETCH_BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi';
const NCBI_API_KEY = '90025e01ed2fc00765c2fe8c5963155e5f08';

// State Object
let state = {
  pmid: '',
  title: '',
  abstract: '',
  predictions: [],      // Raw predictions from API
  filteredPredictions: [] // Predictions filtered by search/sort
};

// DOM References
const DOM = {
  // Navigation & Views Switcher
  viewLanding: document.getElementById('view-landing'),
  viewConsole: document.getElementById('view-console'),
  logoHome: document.getElementById('logo-home'),
  landingNav: document.getElementById('landing-nav'),
  btnLaunchHeader: document.getElementById('btn-launch-header'),
  btnLaunchHero: document.getElementById('btn-launch-hero'),
  btnExitConsole: document.getElementById('btn-exit-console'),
  consoleHeaderActions: document.getElementById('console-header-actions'),

  // Console Inputs
  inputPmid: document.getElementById('input-pmid'),
  inputTitle: document.getElementById('input-title'),
  inputAbstract: document.getElementById('input-abstract'),
  wordCount: document.getElementById('word-count'),

  // Console Actions
  btnFetch: document.getElementById('btn-fetch'),
  btnPredict: document.getElementById('btn-predict'),
  btnPredictSpinner: document.getElementById('predict-spinner'),
  btnClear: document.getElementById('btn-clear'),
  btnRefresh: document.getElementById('btn-refresh'),

  // Alerts
  fetchAlert: document.getElementById('fetch-alert-container'),
  predictAlert: document.getElementById('predict-alert-container'),

  // Results State Panels
  resultsEmpty: document.getElementById('results-empty'),
  resultsLoading: document.getElementById('results-loading'),
  resultsContent: document.getElementById('results-content'),

  // Results Data Components
  termsCountDisplay: document.getElementById('terms-count-display'),
  searchFilter: document.getElementById('search-filter'),
  selectSort: document.getElementById('select-sort'),
  tableBody: document.getElementById('table-body')
};

// ─── INITIALIZATION ───
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  calculateWordCount();
  handleRoute();
});

// Helper: Custom Alert Box Renderer
function showAlert(container, type, message) {
  container.innerHTML = `
    <div class="alert alert-${type}">
      <span>${message}</span>
    </div>
  `;
}

function clearAlert(container) {
  container.innerHTML = '';
}

// Word count calculator
function calculateWordCount() {
  const text = DOM.inputAbstract.value.trim();
  const count = text ? text.split(/\s+/).filter(Boolean).length : 0;
  DOM.wordCount.textContent = `${count} word${count !== 1 ? 's' : ''}`;
}

// Reset workspace inputs
function clearWorkspace() {
  DOM.inputPmid.value = '';
  DOM.inputTitle.value = '';
  DOM.inputAbstract.value = '';
  calculateWordCount();

  clearAlert(DOM.fetchAlert);
  clearAlert(DOM.predictAlert);

  state.predictions = [];
  state.filteredPredictions = [];

  // Reset Results view state
  DOM.resultsLoading.classList.remove('active');
  DOM.resultsContent.classList.remove('active');
  DOM.resultsEmpty.classList.add('active');

  DOM.searchFilter.value = '';

  // Reset Fetch button state
  DOM.btnFetch.textContent = 'Fetch';
}

// ─── ROUTING & VIEW SWITCHING ───
function handleRoute() {
  const path = window.location.pathname;
  if (path === '/workspace' || path === '/predict') {
    DOM.viewLanding.classList.remove('active');
    DOM.viewConsole.classList.add('active');

    // Header adjustments
    DOM.landingNav.classList.add('hidden');
    DOM.btnLaunchHeader.classList.add('hidden');
    DOM.consoleHeaderActions.classList.remove('hidden');
  } else {
    DOM.viewConsole.classList.remove('active');
    DOM.viewLanding.classList.add('active');

    // Header adjustments
    DOM.landingNav.classList.remove('hidden');
    DOM.btnLaunchHeader.classList.remove('hidden');
    DOM.consoleHeaderActions.classList.add('hidden');
  }
}

function switchToConsole() {
  window.history.pushState({}, '', '/workspace');
  handleRoute();
}

function switchToLanding() {
  window.history.pushState({}, '', '/');
  handleRoute();
}

// ─── EVENT LISTENERS ───
function setupEventListeners() {
  // View Switcher Trigger clicks
  DOM.logoHome.addEventListener('click', switchToLanding);
  DOM.btnLaunchHeader.addEventListener('click', switchToConsole);
  DOM.btnLaunchHero.addEventListener('click', switchToConsole);
  DOM.btnExitConsole.addEventListener('click', switchToLanding);

  // Smooth scroll for landing nav links
  const landingNavLinks = DOM.landingNav.querySelectorAll('a[href^="#"]');
  landingNavLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.getAttribute('href').slice(1);
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        DOM.viewLanding.scrollTo({
          top: targetEl.offsetTop,
          behavior: 'smooth'
        });
      }
    });
  });

  // Input fields
  DOM.inputAbstract.addEventListener('input', calculateWordCount);
  DOM.inputPmid.addEventListener('input', () => {
    DOM.btnFetch.textContent = 'Fetch';
  });

  // Console Actions
  DOM.btnRefresh.addEventListener('click', clearWorkspace);
  DOM.btnClear.addEventListener('click', clearWorkspace);
  
  DOM.btnFetch.addEventListener('click', fetchFromPubMed);
  DOM.inputPmid.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') fetchFromPubMed();
  });

  DOM.btnPredict.addEventListener('click', runPrediction);

  // Search & Filter
  DOM.searchFilter.addEventListener('input', filterAndRender);
  DOM.selectSort.addEventListener('change', filterAndRender);

}

// ─── PUBMED ARTICLE FETCH (E-UTILITIES) ───
async function fetchFromPubMed() {
  const pmid = DOM.inputPmid.value.trim();
  
  clearAlert(DOM.fetchAlert);

  if (!pmid) {
    showAlert(DOM.fetchAlert, 'warning', 'Please enter a PMID before fetching.');
    return;
  }
  if (!/^\d+$/.test(pmid)) {
    showAlert(DOM.fetchAlert, 'error', 'PMID must contain only digits (e.g. 33579023).');
    return;
  }

  // Toggle Loading Button State
  DOM.btnFetch.disabled = true;
  DOM.btnFetch.textContent = 'Fetching...';
  let success = false;

  try {
    // Append standard api_key for NCBI to bypass throttling limits
    const url = `${EFETCH_BASE}?db=pubmed&id=${pmid}&rettype=xml&retmode=xml&api_key=${NCBI_API_KEY}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`PubMed E-Utilities returned HTTP ${res.status}.`);
    }

    const text = await res.text();
    const parser = new DOMParser();
    const xml = parser.parseFromString(text, 'application/xml');

    if (xml.querySelector('parsererror')) {
      throw new Error('Could not parse PubMed XML response.');
    }

    const articleSet = xml.querySelector('PubmedArticleSet');
    const article = xml.querySelector('PubmedArticle');
    if (!articleSet || !article) {
      throw new Error(`No article found for PMID ${pmid}. Verify the PMID is correct.`);
    }

    // Parse Title
    const titleEl = xml.querySelector('ArticleTitle');
    const rawTitle = titleEl?.textContent?.trim() ?? '';

    // Parse Abstract (handling single or multiple AbstractText sections)
    const abstractEls = xml.querySelectorAll('AbstractText');
    let rawAbstract = '';
    if (abstractEls.length === 1) {
      rawAbstract = abstractEls[0].textContent?.trim() ?? '';
    } else if (abstractEls.length > 1) {
      rawAbstract = Array.from(abstractEls)
        .map(el => {
          const label = el.getAttribute('Label');
          const txt = el.textContent?.trim() ?? '';
          return label ? `${label}: ${txt}` : txt;
        })
        .filter(Boolean)
        .join('\n\n');
    }

    if (!rawTitle && !rawAbstract) {
      throw new Error('The article was found but has no title or abstract available.');
    }

    // Populate Fields
    DOM.inputTitle.value = rawTitle;
    DOM.inputAbstract.value = rawAbstract;
    calculateWordCount();

    // High utility success message
    showAlert(DOM.fetchAlert, 'success', 'Article imported successfully. Review or edit the metadata before running prediction.');
    clearAlert(DOM.predictAlert);
    success = true;

  } catch (err) {
    let msg = err.message;
    if (err instanceof TypeError) {
      msg = 'Could not reach PubMed. Check your internet connection.';
    }
    showAlert(DOM.fetchAlert, 'error', msg);
  } finally {
    DOM.btnFetch.disabled = false;
    DOM.btnFetch.textContent = success ? 'Fetched' : 'Fetch';
  }
}

// ─── MODEL ML PREDICTION CALL ───
async function runPrediction() {
  const title = DOM.inputTitle.value.trim();
  const abstract = DOM.inputAbstract.value.trim();

  clearAlert(DOM.predictAlert);

  if (!title && !abstract) {
    showAlert(DOM.predictAlert, 'warning', 'Both Title and Abstract are required before predicting.');
    return;
  }
  if (!title) {
    showAlert(DOM.predictAlert, 'warning', 'Title is required.');
    return;
  }
  if (!abstract) {
    showAlert(DOM.predictAlert, 'warning', 'Abstract is required.');
    return;
  }

  // Switch right panel to loading state
  DOM.resultsEmpty.classList.remove('active');
  DOM.resultsContent.classList.remove('active');
  DOM.resultsLoading.classList.add('active');

  DOM.btnPredict.disabled = true;
  DOM.btnPredictSpinner.classList.remove('hidden');

  try {
    const res = await fetch(PREDICT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, abstract, top_k: 50, threshold: 0 }),
    });

    if (!res.ok) {
      const responseBody = await res.text().catch(() => '');
      throw new Error(`Prediction API returned HTTP ${res.status}${responseBody ? ': ' + responseBody.slice(0, 100) : ''}`);
    }

    const data = await res.json();

    // Standardize different API responses formats
    let rawPredictions = [];
    if (Array.isArray(data)) {
      rawPredictions = data;
    } else if (Array.isArray(data?.predictions)) {
      rawPredictions = data.predictions;
    } else if (Array.isArray(data?.results)) {
      rawPredictions = data.results;
    } else if (typeof data === 'object' && data !== null) {
      const firstArrayValue = Object.values(data).find(val => Array.isArray(val));
      if (firstArrayValue) rawPredictions = firstArrayValue;
    }

    if (!rawPredictions.length) {
      throw new Error('The model returned no predictions. Try different text.');
    }

    // Map each prediction object to { term, score }
    state.predictions = rawPredictions.map(item => {
      if (typeof item === 'string') {
        return { term: item, score: null };
      }
      
      const term = item.term ?? item.label ?? item.mesh_term ?? item.name ?? item.descriptor ?? String(item);
      let score = item.score ?? item.confidence ?? item.probability ?? item.prob ?? null;
      
      if (typeof score === 'number') {
        if (score > 1.0) {
          score = score / 100;
        }
      } else {
        score = null;
      }
      return { term, score };
    });

    // Reset search filter
    DOM.searchFilter.value = '';

    // Filter, sort and render the predictions list
    filterAndRender();

    // Switch right panel to results view
    DOM.resultsLoading.classList.remove('active');
    DOM.resultsContent.classList.add('active');

  } catch (err) {
    let msg = err.message;
    if (err instanceof TypeError) {
      msg = 'Could not reach the prediction API. Check your internet connection and try again.';
    }
    showAlert(DOM.predictAlert, 'error', msg);

    // Revert right panel back to empty state
    DOM.resultsLoading.classList.remove('active');
    DOM.resultsEmpty.classList.add('active');
  } finally {
    DOM.btnPredict.disabled = false;
    DOM.btnPredictSpinner.classList.add('hidden');
  }
}

// ─── FILTER AND RENDER TABLE ───
function filterAndRender() {
  const filterText = DOM.searchFilter.value.toLowerCase().trim();
  const sortOption = DOM.selectSort.value;

  // 1. Apply search filter
  let filtered = state.predictions.filter(item => {
    return !filterText || item.term.toLowerCase().includes(filterText);
  });

  // 2. Apply sorting
  filtered.sort((a, b) => {
    if (sortOption === 'score-desc') {
      const scoreA = a.score === null ? -Infinity : a.score;
      const scoreB = b.score === null ? -Infinity : b.score;
      return scoreB - scoreA;
    }
    if (sortOption === 'score-asc') {
      const scoreA = a.score === null ? Infinity : a.score;
      const scoreB = b.score === null ? Infinity : b.score;
      return scoreA - scoreB;
    }
    if (sortOption === 'alpha-asc') {
      return a.term.localeCompare(b.term);
    }
    return 0;
  });

  state.filteredPredictions = filtered;

  // Update counts text (secondary gray text)
  DOM.termsCountDisplay.textContent = `(${filtered.length} terms found)`;

  // Clear rows
  DOM.tableBody.innerHTML = '';

  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="3" style="text-align: center; padding: 24px; color: var(--text-muted);">No matching predicted terms.</td>`;
    DOM.tableBody.appendChild(tr);
    return;
  }

  // Populate Table rows
  filtered.forEach((item, index) => {
    const tr = document.createElement('tr');
    const pct = item.score !== null ? Math.round(item.score * 100) : null;
    
    // Semantic color mappings: Green (High), Yellow (Medium), Gray (Neutral)
    let badgeClass = 'score-neutral';
    if (pct !== null) {
      if (pct >= 80) {
        badgeClass = 'score-high';
      } else if (pct >= 50) {
        badgeClass = 'score-medium';
      }
    }

    const rank = index + 1;
    const termName = item.term;
    const scoreText = pct !== null ? `${pct}%` : 'N/A';

    tr.innerHTML = `
      <td class="col-rank">${rank}</td>
      <td class="col-term">${termName}</td>
      <td class="col-score">
        <span class="score-badge ${badgeClass}">${scoreText}</span>
      </td>
    `;
    DOM.tableBody.appendChild(tr);
  });
}



// Global Routing Event
window.addEventListener('popstate', handleRoute);
