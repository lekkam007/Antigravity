// Global State
let allReleases = [];
let filteredReleases = [];
let selectedRelease = null;
let selectedText = "";
let activeCategory = "all";
let searchQuery = "";

// Progress Circle Constants
const CIRCLE_RADIUS = 9;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS; // ~56.54

// DOM Elements
const elements = {
    refreshBtn: document.getElementById('refresh-btn'),
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    tabButtons: document.querySelectorAll('.tab-btn'),
    notesList: document.getElementById('notes-list'),
    loadingSkeleton: document.getElementById('loading-skeleton'),
    noResults: document.getElementById('no-results'),
    detailWelcome: document.getElementById('detail-welcome'),
    detailContentArea: document.getElementById('detail-content-area'),
    detailTag: document.getElementById('detail-tag'),
    detailDate: document.getElementById('detail-date'),
    detailTitle: document.getElementById('detail-title'),
    detailBody: document.getElementById('detail-body'),
    tweetComposerTriggerBtn: document.getElementById('tweet-composer-trigger-btn'),
    
    // Modal Elements
    tweetModal: document.getElementById('tweet-modal'),
    closeModalBtn: document.getElementById('close-modal-btn'),
    tweetText: document.getElementById('tweet-text'),
    charCounter: document.getElementById('char-counter'),
    charProgress: document.getElementById('char-progress'),
    selectionHelper: document.getElementById('selection-helper'),
    helperSelectionText: document.getElementById('helper-selection-text'),
    removeSelectionBtn: document.getElementById('remove-selection-btn'),
    insertSelectionBtn: document.getElementById('insert-selection-btn'),
    simulateTweetBtn: document.getElementById('simulate-tweet-btn'),
    openTwitterIntentBtn: document.getElementById('open-twitter-intent-btn'),
    toastContainer: document.getElementById('toast-container')
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    fetchReleases();
    initCircleProgress();
});

// Event Listeners Setup
function setupEventListeners() {
    // Refresh Notes
    elements.refreshBtn.addEventListener('click', fetchReleases);
    
    // Search input
    elements.searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        elements.clearSearchBtn.style.display = searchQuery ? 'flex' : 'none';
        filterAndRender();
    });
    
    // Clear Search
    elements.clearSearchBtn.addEventListener('click', () => {
        elements.searchInput.value = '';
        searchQuery = '';
        elements.clearSearchBtn.style.display = 'none';
        filterAndRender();
        elements.searchInput.focus();
    });
    
    // Category Tabs
    elements.tabButtons.forEach(button => {
        button.addEventListener('click', (e) => {
            elements.tabButtons.forEach(btn => {
                btn.classList.remove('active');
                btn.setAttribute('aria-selected', 'false');
            });
            const clickedTab = e.currentTarget;
            clickedTab.classList.add('active');
            clickedTab.setAttribute('aria-selected', 'true');
            activeCategory = clickedTab.dataset.category;
            filterAndRender();
        });
    });

    // Share / Tweet Composer Modal Open
    elements.tweetComposerTriggerBtn.addEventListener('click', openTweetModal);
    
    // Close Modal
    elements.closeModalBtn.addEventListener('click', closeTweetModal);
    
    // Close modal on click outside
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) closeTweetModal();
    });
    
    // Update Tweet char count
    elements.tweetText.addEventListener('input', updateCharCount);
    
    // Capture user text selection in detail view
    elements.detailBody.addEventListener('mouseup', handleTextSelection);
    elements.detailBody.addEventListener('keyup', handleTextSelection);
    
    // Use selected text in Tweet
    elements.insertSelectionBtn.addEventListener('click', insertSelectedTextIntoComposer);
    elements.removeSelectionBtn.addEventListener('click', clearComposerSelection);
    
    // Post actions
    elements.simulateTweetBtn.addEventListener('click', simulateTweetPost);
    elements.openTwitterIntentBtn.addEventListener('click', openTwitterIntent);
}

// Circle Progress SVG Setup
function initCircleProgress() {
    elements.charProgress.style.strokeDasharray = CIRCLE_CIRCUMFERENCE;
    elements.charProgress.style.strokeDashoffset = CIRCLE_CIRCUMFERENCE;
}

// Fetch Release Notes from Flask API
async function fetchReleases() {
    // UI state loading
    elements.refreshBtn.classList.add('refreshing');
    elements.notesList.style.display = 'none';
    elements.noResults.style.display = 'none';
    elements.loadingSkeleton.style.display = 'flex';
    
    try {
        const response = await fetch('/api/releases');
        const result = await response.json();
        
        if (result.success) {
            allReleases = result.data;
            filterAndRender();
            showToast(`Loaded ${result.count} release updates successfully.`, 'success');
        } else {
            throw new Error(result.error || 'Failed to fetch release notes');
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        showToast(error.message || 'Error connecting to server.', 'error');
        elements.noResults.style.display = 'flex';
    } finally {
        elements.refreshBtn.classList.remove('refreshing');
        elements.loadingSkeleton.style.display = 'none';
        elements.notesList.style.display = 'flex';
    }
}

// Filter and Render Release Notes
function filterAndRender() {
    filteredReleases = allReleases.filter(release => {
        // Category Filter
        const categoryMatch = activeCategory === "all" || release.category === activeCategory;
        
        // Search Query Filter
        const queryMatch = !searchQuery || 
            release.title.toLowerCase().includes(searchQuery) || 
            release.summary.toLowerCase().includes(searchQuery) ||
            release.content.toLowerCase().includes(searchQuery);
            
        return categoryMatch && queryMatch;
    });
    
    renderList();
}

// Render the List UI
function renderList() {
    elements.notesList.innerHTML = '';
    
    if (filteredReleases.length === 0) {
        elements.noResults.style.display = 'flex';
        return;
    }
    
    elements.noResults.style.display = 'none';
    
    filteredReleases.forEach(release => {
        const card = document.createElement('div');
        card.className = `note-item ${selectedRelease && selectedRelease.id === release.id ? 'active' : ''}`;
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        
        const categoryClass = release.category.toLowerCase();
        
        card.innerHTML = `
            <div class="note-item-meta">
                <span class="tag ${categoryClass}">${release.category}</span>
                <span class="note-item-date">${release.display_date}</span>
            </div>
            <h3 class="note-item-title">${escapeHTML(release.title)}</h3>
            <p class="note-item-desc">${escapeHTML(release.summary)}</p>
        `;
        
        // Click and Keyboard accessibility
        const select = () => selectRelease(release);
        card.addEventListener('click', select);
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                select();
            }
        });
        
        elements.notesList.appendChild(card);
    });
}

// Select Release note to show details
function selectRelease(release) {
    selectedRelease = release;
    
    // Highlight item in list
    document.querySelectorAll('.note-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Re-render list to ensure correct active card is styled
    const activeIndex = filteredReleases.findIndex(r => r.id === release.id);
    if (activeIndex !== -1) {
        const items = elements.notesList.children;
        if (items[activeIndex]) {
            items[activeIndex].classList.add('active');
        }
    }
    
    // Fill detailed card
    elements.detailWelcome.style.display = 'none';
    elements.detailContentArea.style.display = 'flex';
    
    // Tag class setup
    elements.detailTag.className = `tag ${release.category.toLowerCase()}`;
    elements.detailTag.textContent = release.category;
    
    elements.detailDate.textContent = release.display_date;
    elements.detailTitle.textContent = release.title;
    elements.detailBody.innerHTML = release.content;
    
    // Reset selection state
    selectedText = "";
    clearComposerSelection();
    
    // Scroll detail panel to top
    elements.detailContentArea.scrollTop = 0;
}

// Text selection handling
function handleTextSelection() {
    const selection = window.getSelection();
    const text = selection.toString().trim();
    
    if (text && elements.detailBody.contains(selection.anchorNode)) {
        selectedText = text;
        
        // Show selection indicator / helper in compose button if modal is not open
        if (elements.tweetModal.style.display === 'none') {
            // Toast notification that user can now compose
            showToast('Text highlighted! Click "Share" to compose a tweet with it.', 'success', 2500);
        }
    }
}

// Open Tweet Modal
function openTweetModal() {
    if (!selectedRelease) {
        showToast('Please select a release note first.', 'error');
        return;
    }
    
    // Display Modal
    elements.tweetModal.style.display = 'flex';
    document.body.style.overflow = 'hidden'; // Lock background scroll
    
    // Generate pre-filled tweet content
    let prefilledText = "";
    
    if (selectedText) {
        // Pre-fill with highlighted selection if present
        prefilledText = `BigQuery Update: "${truncateString(selectedText, 140)}"\n\nRead more details: #BigQuery #GoogleCloud`;
        showSelectionInComposer(selectedText);
    } else {
        // Default text if no selection
        const cleanedTitle = selectedRelease.title.replace(/BigQuery/gi, '').trim();
        prefilledText = `New Google Cloud BigQuery Update:\n\n"${truncateString(cleanedTitle, 120)}"\n\n#BigQuery #GoogleCloud`;
        elements.selectionHelper.style.display = 'none';
    }
    
    elements.tweetText.value = prefilledText;
    updateCharCount();
    elements.tweetText.focus();
    
    // Set text selection range to allow immediate editing
    elements.tweetText.setSelectionRange(elements.tweetText.value.length, elements.tweetText.value.length);
}

// Show selection in composer helper box
function showSelectionInComposer(text) {
    elements.helperSelectionText.textContent = `"${text}"`;
    elements.selectionHelper.style.display = 'block';
    elements.insertSelectionBtn.style.display = 'none'; // already using it
}

// Close Tweet Modal
function closeTweetModal() {
    elements.tweetModal.style.display = 'none';
    document.body.style.overflow = ''; // Unlock scroll
}

// Insert selected text at cursor or at start
function insertSelectedTextIntoComposer() {
    if (!selectedText) {
        showToast('No text selection detected in the article.', 'error');
        return;
    }
    
    const textarea = elements.tweetText;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    
    const insertedText = `"${selectedText}"`;
    const newText = text.substring(0, start) + insertedText + text.substring(end);
    
    textarea.value = newText;
    showSelectionInComposer(selectedText);
    
    // Move cursor to end of inserted text
    const newCursorPos = start + insertedText.length;
    textarea.focus();
    textarea.setSelectionRange(newCursorPos, newCursorPos);
    
    updateCharCount();
    showToast('Inserted selection into composer.', 'success');
}

// Clear selection from composer
function clearComposerSelection() {
    selectedText = "";
    elements.selectionHelper.style.display = 'none';
    // If modal is open, update UI
    elements.insertSelectionBtn.style.display = 'inline-flex';
}

// Character counter and visual circle update
function updateCharCount() {
    const textLength = elements.tweetText.value.length;
    const limit = 280;
    const remaining = limit - textLength;
    
    elements.charCounter.textContent = remaining;
    
    // Style adjustments
    if (remaining < 0) {
        elements.charCounter.classList.add('char-counter-warning');
        elements.charProgress.style.stroke = 'var(--color-depr)';
    } else if (remaining <= 20) {
        elements.charCounter.classList.remove('char-counter-warning');
        elements.charProgress.style.stroke = 'var(--accent)';
    } else {
        elements.charCounter.classList.remove('char-counter-warning');
        elements.charProgress.style.stroke = 'var(--primary)';
    }
    
    // Circular Progress Ring animation
    const progress = Math.min(textLength / limit, 1);
    const offset = CIRCLE_CIRCUMFERENCE - (progress * CIRCLE_CIRCUMFERENCE);
    elements.charProgress.style.strokeDashoffset = offset;
}

// Open real Twitter web intent to share
function openTwitterIntent() {
    const text = elements.tweetText.value;
    
    if (text.length > 280) {
        showToast('Your update exceeds the 280 character limit!', 'error');
        return;
    }
    
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    closeTweetModal();
    showToast('Opened Twitter sharing portal.', 'success');
}

// Simulate post inside application (mock response)
function simulateTweetPost() {
    const text = elements.tweetText.value;
    
    if (text.length > 280) {
        showToast('Your update exceeds the 280 character limit!', 'error');
        return;
    }
    
    closeTweetModal();
    
    // Create animated progress indicator toast
    showToast('Simulating social post publication...', 'info');
    
    setTimeout(() => {
        showToast('Post simulated successfully! Checked tags, text limits, and links.', 'success', 4000);
    }, 1800);
}

// Helper Utilities
function escapeHTML(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function truncateString(str, num) {
    if (!str) return "";
    if (str.length <= num) return str;
    return str.slice(0, num) + '...';
}

function showToast(message, type = 'success', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    // Choose icon
    let iconSvg = '';
    if (type === 'success') {
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" width="20" height="20"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
    } else if (type === 'error') {
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" width="20" height="20"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
    } else { // info
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" width="20" height="20"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
    }
    
    toast.innerHTML = `
        ${iconSvg}
        <span>${message}</span>
    `;
    
    elements.toastContainer.appendChild(toast);
    
    // Remove toast after duration
    setTimeout(() => {
        toast.style.animation = 'toastOut 0.3s cubic-bezier(0.36, 0.07, 0.19, 0.97) forwards';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, duration);
}
