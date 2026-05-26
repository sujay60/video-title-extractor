// State
let apiKey = localStorage.getItem('yt_api_key') || '';
let csvData = [];
let csvHeaders = [];
let isProcessing = false;
let isPaused = false;
let processedCount = 0;
let successCount = 0;
let failedCount = 0;

// DOM Elements
const inputApiKey = document.getElementById('api-key-input');
const btnSaveKey = document.getElementById('btn-save-key');
const uploadZone = document.getElementById('upload-zone');
const fileInput = document.getElementById('file-input');
const tableBody = document.getElementById('table-body');
const emptyState = document.getElementById('empty-state');
const statTotal = document.getElementById('stat-total');
const statProcessed = document.getElementById('stat-processed');
const statSuccess = document.getElementById('stat-success');
const statFailed = document.getElementById('stat-failed');
const progressBar = document.getElementById('progress-bar');
const progressPercentage = document.getElementById('progress-percentage');
const btnStart = document.getElementById('btn-start');
const btnPause = document.getElementById('btn-pause');
const btnClear = document.getElementById('btn-clear');
const btnDownload = document.getElementById('btn-download');
const statusBadge = document.getElementById('status-indicator');
const statusText = document.getElementById('status-text');

// Initialize
if (apiKey) {
    inputApiKey.value = apiKey;
}

// Event Listeners
btnSaveKey.addEventListener('click', () => {
    const key = inputApiKey.value.trim();
    if (key) {
        localStorage.setItem('yt_api_key', key);
        apiKey = key;
        btnSaveKey.textContent = 'Saved!';
        btnSaveKey.style.background = 'rgba(16, 185, 129, 0.2)';
        setTimeout(() => {
            btnSaveKey.textContent = 'Save Key';
            btnSaveKey.style.background = '';
        }, 2000);
    }
});

// Drag and drop handling
uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('dragover');
});

uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('dragover');
});

uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) {
        handleFile(e.dataTransfer.files[0]);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) {
        handleFile(e.target.files[0]);
    }
});

btnClear.addEventListener('click', () => {
    csvData = [];
    csvHeaders = [];
    processedCount = 0;
    successCount = 0;
    failedCount = 0;
    isProcessing = false;
    isPaused = false;
    updateUI();
});

btnStart.addEventListener('click', async () => {
    if (!apiKey) {
        alert('Please enter and save your YouTube Data API Key first.');
        inputApiKey.focus();
        return;
    }
    
    if (isPaused) {
        isPaused = false;
        btnPause.disabled = false;
        btnStart.disabled = true;
        setStatus('running', 'Extraction in progress...');
        processQueue();
    } else {
        isProcessing = true;
        isPaused = false;
        btnStart.disabled = true;
        btnPause.disabled = false;
        btnClear.disabled = true;
        setStatus('running', 'Extraction in progress...');
        processQueue();
    }
});

btnPause.addEventListener('click', () => {
    isPaused = true;
    btnPause.disabled = true;
    btnStart.disabled = false;
    setStatus('idle', 'Paused');
});

btnDownload.addEventListener('click', () => {
    if (!csvData.length) return;
    
    // Create export data mapping the original rows + new columns
    const exportData = csvData.map(row => {
        const out = { ...row.original };
        out['Latest Video Title'] = row.extractedTitle || '';
        out['Latest Video URL'] = row.extractedUrl || '';
        return out;
    });

    const csvStr = Papa.unparse(exportData);
    const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'enriched_channels.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});

function handleFile(file) {
    if (file.type !== 'text/csv' && !file.name.endsWith('.csv')) {
        alert('Please upload a valid CSV file.');
        return;
    }

    setStatus('loading', 'Parsing CSV...');
    
    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: function(results) {
            if (!results.data || !results.data.length) {
                alert('CSV file is empty or invalid.');
                setStatus('idle', 'Ready to start');
                return;
            }

            csvHeaders = results.meta.fields;
            
            // Find the link column
            const linkCol = csvHeaders.find(h => 
                h.toLowerCase().includes('link') || 
                h.toLowerCase().includes('url') ||
                h.toLowerCase() === 'channel'
            );

            if (!linkCol) {
                alert('Could not find a column containing channel links. Please ensure your CSV has a column named "Link" or "URL".');
                setStatus('idle', 'Ready to start');
                return;
            }

            // Initialize data
            csvData = results.data.map((row, index) => ({
                id: index,
                original: row,
                linkCol: linkCol,
                channelLink: row[linkCol],
                status: 'pending', // pending, loading, success, error
                extractedTitle: null,
                extractedUrl: null,
                errorMsg: null
            }));

            processedCount = 0;
            successCount = 0;
            failedCount = 0;
            isProcessing = false;
            isPaused = false;
            
            updateUI();
            setStatus('idle', 'Ready to start');
        },
        error: function(err) {
            alert('Error parsing CSV: ' + err.message);
            setStatus('idle', 'Ready to start');
        }
    });
}

function updateUI() {
    statTotal.textContent = csvData.length;
    statProcessed.textContent = processedCount;
    statSuccess.textContent = successCount;
    statFailed.textContent = failedCount;

    const pct = csvData.length ? Math.round((processedCount / csvData.length) * 100) : 0;
    progressBar.style.width = `${pct}%`;
    progressPercentage.textContent = `${pct}%`;

    if (csvData.length > 0) {
        emptyState.style.display = 'none';
        btnStart.disabled = isProcessing && !isPaused;
        btnClear.disabled = isProcessing && !isPaused;
        btnDownload.disabled = false;
        
        // Render table
        tableBody.innerHTML = '';
        const displayData = csvData.slice(0, 100); // Only show first 100 for perf
        
        displayData.forEach(row => {
            const tr = document.createElement('tr');
            
            let statusHtml = '<div class="row-status status-pending">Pending</div>';
            if (row.status === 'loading') {
                statusHtml = '<div class="row-status status-loading"><div class="spinner"></div> Fetching</div>';
            } else if (row.status === 'success') {
                statusHtml = '<div class="row-status status-success-row">✓ Success</div>';
            } else if (row.status === 'error') {
                statusHtml = `<div class="row-status status-error" title="${row.errorMsg}">✗ Error</div>`;
            }

            let titleHtml = '<span style="color: var(--text-secondary);">Waiting...</span>';
            if (row.extractedTitle) {
                titleHtml = `<a href="${row.extractedUrl}" target="_blank" class="video-link">${row.extractedTitle}</a>`;
            } else if (row.status === 'error') {
                titleHtml = `<span style="color: var(--accent-danger); font-size: 0.85rem;">${row.errorMsg}</span>`;
            }

            tr.innerHTML = `
                <td>${row.id + 1}</td>
                <td><div style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${row.channelLink}">${row.channelLink || 'N/A'}</div></td>
                <td>${titleHtml}</td>
                <td>${statusHtml}</td>
            `;
            tableBody.appendChild(tr);
        });
        
        if (csvData.length > 100) {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td colspan="4" style="text-align: center; color: var(--text-secondary); padding: 1rem;">... and ${csvData.length - 100} more rows</td>`;
            tableBody.appendChild(tr);
        }

    } else {
        emptyState.style.display = 'block';
        tableBody.innerHTML = '';
        btnStart.disabled = true;
        btnPause.disabled = true;
        btnClear.disabled = true;
        btnDownload.disabled = true;
    }
}

function setStatus(state, text) {
    statusBadge.className = 'status-badge status-' + state;
    statusText.textContent = text;
}

// Extract handle/id from YouTube URL
function extractChannelIdOrHandle(url) {
    if (!url) return null;
    const match = url.match(/youtube\.com\/(c\/|channel\/|user\/|@)?([^/?&]+)/);
    if (!match) return null;
    const type = match[1];
    const id = match[2];
    
    if (type === 'channel/') return { type: 'id', value: id };
    if (url.includes('@') || type === '@') return { type: 'handle', value: id };
    
    // For legacy /user/ or /c/ or just youtube.com/name
    return { type: 'forUsername', value: id };
}

// Convert ISO 8601 duration to seconds
function parseDuration(duration) {
    const match = duration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
    if (!match) return 0;
    const hours = (parseInt(match[1]) || 0);
    const minutes = (parseInt(match[2]) || 0);
    const seconds = (parseInt(match[3]) || 0);
    return hours * 3600 + minutes * 60 + seconds;
}

// API Functions
async function fetchLatestLongVideo(channelLink) {
    const channelInfo = extractChannelIdOrHandle(channelLink);
    if (!channelInfo) throw new Error("Invalid YouTube URL");

    let channelId = null;
    let uploadsPlaylistId = null;

    // 1. Get Channel Info (to find the uploads playlist)
    let url = `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&key=${apiKey}`;
    if (channelInfo.type === 'id') url += `&id=${channelInfo.value}`;
    else if (channelInfo.type === 'forUsername') url += `&forUsername=${channelInfo.value}`;
    else url += `&forHandle=${channelInfo.value}`;

    const chanResp = await fetch(url);
    const chanData = await chanResp.json();

    if (chanData.error) throw new Error(chanData.error.message);
    if (!chanData.items || !chanData.items.length) throw new Error("Channel not found");

    uploadsPlaylistId = chanData.items[0].contentDetails.relatedPlaylists.uploads;

    // 2. Get latest 10 videos from uploads playlist
    const plUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${uploadsPlaylistId}&maxResults=10&key=${apiKey}`;
    const plResp = await fetch(plUrl);
    const plData = await plResp.json();
    
    if (plData.error) throw new Error(plData.error.message);
    if (!plData.items || !plData.items.length) throw new Error("No videos found");

    // 3. Get video details (to check duration)
    const videoIds = plData.items.map(item => item.snippet.resourceId.videoId).join(',');
    const vidUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${videoIds}&key=${apiKey}`;
    const vidResp = await fetch(vidUrl);
    const vidData = await vidResp.json();

    if (vidData.error) throw new Error(vidData.error.message);

    // 4. Find first video > 60 seconds (ignore Shorts)
    for (const vid of vidData.items) {
        const durationSecs = parseDuration(vid.contentDetails.duration);
        
        // YouTube Shorts are generally <= 60 seconds
        // Also sometimes marked with #shorts, but duration is the safest bet
        if (durationSecs > 60) {
            return {
                title: vid.snippet.title,
                url: `https://www.youtube.com/watch?v=${vid.id}`
            };
        }
    }

    throw new Error("No long videos found recently");
}

async function processQueue() {
    let hasMore = true;
    
    while (hasMore && !isPaused) {
        // Find next pending
        const nextIdx = csvData.findIndex(r => r.status === 'pending');
        if (nextIdx === -1) {
            hasMore = false;
            break;
        }

        const row = csvData[nextIdx];
        row.status = 'loading';
        updateUI(); // Quick UI update for loading state

        try {
            const result = await fetchLatestLongVideo(row.channelLink);
            row.extractedTitle = result.title;
            row.extractedUrl = result.url;
            row.status = 'success';
            successCount++;
        } catch (err) {
            row.status = 'error';
            row.errorMsg = err.message;
            failedCount++;
        }

        processedCount++;
        updateUI();
        
        // Small delay to respect rate limits (e.g. 200ms)
        await new Promise(r => setTimeout(r, 200));
    }

    if (!hasMore) {
        isProcessing = false;
        btnStart.disabled = false;
        btnStart.textContent = '▶️ Start Extraction';
        btnPause.disabled = true;
        btnClear.disabled = false;
        btnDownload.disabled = false;
        setStatus('done', 'Extraction Complete!');
    }
}
