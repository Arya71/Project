// static/gov/main.js
document.addEventListener('DOMContentLoaded', function () {
    let map;
    let ngoMarkers = {};

    // 1. Initialize Leaflet Map
    function initMap() {
        // Set a default view, e.g., a global perspective
        map = L.map('map').setView([20, 0], 2);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 18,
            attribution: '© OpenStreetMap contributors'
        }).addTo(map);
    }

    // 2. Fetch NGO Data and Populate UI
    async function loadNgos() {
        try {
            const response = await fetch('/api/ngos');
            // For debugging: log the raw response from the server to the browser console
            console.log("Raw response from /api/ngos:", response);

            if (!response.ok) {
                // This will catch HTTP errors like 500, 404, etc.
                throw new Error(`Server responded with status: ${response.status}`);
            }

            const data = await response.json();
            // For debugging: log the parsed JSON data to the browser console
            console.log("Parsed data from /api/ngos:", data);

            if (!data || !data.ok) {
                // This checks if the JSON itself indicates success
                throw new Error('API response was successful, but the data format is incorrect. Missing "ok: true".');
            }

            const ngoList = document.getElementById('ngo-list');
            const totalNgosKpi = document.getElementById('total-ngos-kpi');
            const totalAoisKpi = document.getElementById('total-aois-kpi');
            
            ngoList.innerHTML = ''; // Clear loading message
            
            if (!data.ngos || data.ngos.length === 0) {
                ngoList.innerHTML = '<li class="list-group-item text-muted">No NGOs found.</li>';
                // Update KPIs to zero
                totalNgosKpi.textContent = 0;
                totalAoisKpi.textContent = 0;
                return;
            }

            // Update KPIs
            totalNgosKpi.textContent = data.stats.total_ngos || 0;
            totalAoisKpi.textContent = data.stats.total_aois || 0;

            // Clear existing map markers before adding new ones
            Object.values(ngoMarkers).forEach(marker => map.removeLayer(marker));
            ngoMarkers = {};

            const bounds = [];

            data.ngos.forEach(ngo => {
                // Populate the list
                const listItem = document.createElement('li');
                listItem.className = 'list-group-item ngo-list-item d-flex justify-content-between align-items-center';
                listItem.dataset.ngoId = ngo.id;
                listItem.innerHTML = `
                    <div>
                        <div class="fw-bold">${ngo.name}</div>
                        <small class="text-muted">${ngo.area || 'N/A'}, ${ngo.country || 'N/A'}</small>
                    </div>
                    <span class="badge bg-primary rounded-pill">${ngo.aoi_count} AOIs</span>
                `;
                listItem.addEventListener('click', () => selectNgo(ngo));
                ngoList.appendChild(listItem);

                // Add a marker to the map if lat/lon exist
                if (ngo.latitude && ngo.longitude) {
                    const marker = L.marker([ngo.latitude, ngo.longitude])
                        .addTo(map)
                        .bindPopup(`<b>${ngo.name}</b><br>${ngo.area}, ${ngo.country}`);
                    
                    marker.on('click', () => selectNgo(ngo));
                    ngoMarkers[ngo.id] = marker;
                    bounds.push([ngo.latitude, ngo.longitude]);
                }
            });
            
            // Adjust map view to fit all markers
            if (bounds.length > 0) {
                map.fitBounds(bounds, { padding: [50, 50] });
            }

        } catch (error) {
            console.error('Error loading NGOs:', error);
            const ngoList = document.getElementById('ngo-list');
            ngoList.innerHTML = '<li class="list-group-item text-danger">Could not load NGO data. Check browser console for details.</li>';
        }
    }

    // 3

