// Nepal geography constants — shared by all source modules
// Bounding box, provinces, cities, river gauge points

// National bounding box (slightly padded to catch border events: Indian border belt + Tibet side)
export const NEPAL_BBOX = { west: 80.0, south: 26.3, east: 88.3, north: 30.6 };

// Seismic monitoring box — wider, because Himalayan-arc quakes outside the border shake Nepal
export const SEISMIC_BBOX = { west: 78.5, south: 25.5, east: 90.0, north: 31.5 };

// Seven provinces with approximate bounding boxes (for FIRMS fire breakdown)
export const PROVINCES = {
  koshi:          { west: 86.0, south: 26.3, east: 88.3, north: 28.2, label: 'Koshi' },
  madhesh:        { west: 84.5, south: 26.3, east: 86.5, north: 27.3, label: 'Madhesh' },
  bagmati:        { west: 84.5, south: 27.2, east: 86.6, north: 28.4, label: 'Bagmati' },
  gandaki:        { west: 82.9, south: 27.4, east: 85.2, north: 29.4, label: 'Gandaki' },
  lumbini:        { west: 81.5, south: 27.0, east: 84.0, north: 28.5, label: 'Lumbini' },
  karnali:        { west: 80.9, south: 28.2, east: 83.7, north: 30.4, label: 'Karnali' },
  sudurpashchim:  { west: 80.0, south: 28.3, east: 81.8, north: 30.2, label: 'Sudurpashchim' },
};

// Major cities — weather + air quality grid
export const CITIES = [
  { name: 'Kathmandu',   lat: 27.7172, lon: 85.3240, pop: 1500000 },
  { name: 'Pokhara',     lat: 28.2096, lon: 83.9856, pop: 600000 },
  { name: 'Biratnagar',  lat: 26.4525, lon: 87.2718, pop: 250000 },
  { name: 'Birgunj',     lat: 27.0104, lon: 84.8770, pop: 280000 },
  { name: 'Nepalgunj',   lat: 28.0500, lon: 81.6167, pop: 200000 },
  { name: 'Dhangadhi',   lat: 28.6833, lon: 80.6000, pop: 200000 },
  { name: 'Janakpur',    lat: 26.7271, lon: 85.9407, pop: 195000 },
  { name: 'Bharatpur',   lat: 27.6833, lon: 84.4333, pop: 370000 },
];

// Mountain / trekking weather points
export const MOUNTAIN_POINTS = [
  { name: 'Namche Bazaar (Everest region)', lat: 27.8069, lon: 86.7140, elev: 3440 },
  { name: 'Everest Base Camp',              lat: 28.0026, lon: 86.8528, elev: 5364 },
  { name: 'Annapurna Base Camp',            lat: 28.5300, lon: 83.8780, elev: 4130 },
  { name: 'Jomsom (Mustang)',               lat: 28.7806, lon: 83.7230, elev: 2720 },
];

// Key river gauge points for GloFAS discharge monitoring
// Chosen near DHM's own flood-forecasting stations on Nepal's major basins
export const RIVER_GAUGES = [
  { name: 'Koshi at Chatara',          river: 'Saptakoshi',  lat: 26.8650, lon: 87.1580, basin: 'Koshi' },
  { name: 'Narayani at Devghat',       river: 'Narayani',    lat: 27.7080, lon: 84.4310, basin: 'Gandaki' },
  { name: 'Karnali at Chisapani',      river: 'Karnali',     lat: 28.6430, lon: 81.2890, basin: 'Karnali' },
  { name: 'Bagmati at Khokana',        river: 'Bagmati',     lat: 27.6320, lon: 85.2920, basin: 'Bagmati' },
  { name: 'West Rapti at Kusum',       river: 'West Rapti',  lat: 27.8990, lon: 82.1170, basin: 'Rapti' },
  { name: 'Babai at Chepang',          river: 'Babai',       lat: 28.2620, lon: 81.8530, basin: 'Babai' },
  { name: 'Kankai at Mainachuli',      river: 'Kankai',      lat: 26.6890, lon: 87.8770, basin: 'Kankai' },
  { name: 'Mahakali at Banbasa',       river: 'Mahakali',    lat: 29.0010, lon: 80.1100, basin: 'Mahakali' },
];

// Airports (for flight context)
export const AIRPORTS = [
  { icao: 'VNKT', name: 'Tribhuvan Intl (KTM)', lat: 27.6966, lon: 85.3591 },
  { icao: 'VNPR', name: 'Pokhara Intl',          lat: 28.1819, lon: 83.9820 },
  { icao: 'VNBW', name: 'Gautam Buddha Intl',    lat: 27.5057, lon: 83.4163 },
  { icao: 'VNLK', name: 'Lukla (Tenzing-Hillary)', lat: 27.6869, lon: 86.7314 },
];

// Geo-tagging keyword map for Nepali news headlines → coordinates
export const GEO_KEYWORDS = {
  'Kathmandu': [27.7172, 85.3240], 'Lalitpur': [27.6644, 85.3188], 'Patan': [27.6644, 85.3188],
  'Bhaktapur': [27.6710, 85.4298], 'Pokhara': [28.2096, 83.9856], 'Chitwan': [27.5291, 84.3542],
  'Biratnagar': [26.4525, 87.2718], 'Birgunj': [27.0104, 84.8770], 'Janakpur': [26.7271, 85.9407],
  'Nepalgunj': [28.0500, 81.6167], 'Dhangadhi': [28.6833, 80.6000], 'Butwal': [27.7006, 83.4484],
  'Hetauda': [27.4287, 85.0322], 'Dharan': [26.8147, 87.2799], 'Itahari': [26.6646, 87.2718],
  'Bharatpur': [27.6833, 84.4333], 'Gorkha': [28.0000, 84.6333], 'Mustang': [28.9985, 83.8473],
  'Solukhumbu': [27.7000, 86.6000], 'Everest': [27.9881, 86.9250], 'Sagarmatha': [27.9881, 86.9250],
  'Annapurna': [28.5961, 83.8203], 'Lumbini': [27.4694, 83.2756], 'Lukla': [27.6869, 86.7314],
  'Rasuwa': [28.1500, 85.3000], 'Sindhupalchok': [27.9500, 85.7000], 'Dolakha': [27.7800, 86.1800],
  'Jumla': [29.2742, 82.1838], 'Humla': [29.9667, 81.8167], 'Mugu': [29.5500, 82.3667],
  'Surkhet': [28.6000, 81.6333], 'Dadeldhura': [29.3000, 80.5833], 'Ilam': [26.9111, 87.9284],
  'Jhapa': [26.5455, 87.8942], 'Morang': [26.6799, 87.4592], 'Sunsari': [26.6271, 87.1789],
  'Saptari': [26.6233, 86.7479], 'Siraha': [26.6541, 86.2070], 'Bara': [27.0333, 85.0500],
  'Parsa': [27.1500, 84.8833], 'Rautahat': [26.9500, 85.3000], 'Sarlahi': [26.9833, 85.5667],
  'Kailali': [28.6833, 80.8333], 'Kanchanpur': [28.8333, 80.3333], 'Banke': [28.0500, 81.6167],
  'Bardiya': [28.3000, 81.4167], 'Dang': [28.0000, 82.3000], 'Kapilvastu': [27.5500, 83.0500],
  'Rupandehi': [27.6264, 83.3789], 'Palpa': [27.8667, 83.5500], 'Tansen': [27.8667, 83.5500],
  'Syangja': [28.0900, 83.8700], 'Kaski': [28.2622, 83.9717], 'Lamjung': [28.2766, 84.3542],
  'Manang': [28.6667, 84.0167], 'Dolpa': [29.0500, 82.9000], 'Taplejung': [27.3500, 87.6667],
  'Khumbu': [27.9000, 86.7000], 'Terai': [27.0, 84.5], 'Madhesh': [26.9, 85.6],
  'Singha Durbar': [27.6986, 85.3215], 'Baluwatar': [27.7290, 85.3290], 'TIA': [27.6966, 85.3591],
  'Tribhuvan': [27.6966, 85.3591], 'Koshi': [26.9, 87.0], 'Karnali': [29.0, 82.2],
  'Gandaki': [28.4, 84.0], 'Bagmati': [27.7, 85.3], 'Melamchi': [27.8333, 85.5667],
  'Tatopani': [27.9333, 85.9500], 'Rasuwagadhi': [28.2769, 85.3797], 'Kodari': [27.9700, 85.9600],
  'Kakarbhitta': [26.6500, 88.1500], 'Sunauli': [27.5167, 83.4500], 'Belahiya': [27.5028, 83.4500],
};

// District epicentre name normalization for quakes
export function nearestPlace(lat, lon) {
  let best = null, bestD = Infinity;
  const all = [...CITIES, ...Object.entries(GEO_KEYWORDS).map(([name, [la, lo]]) => ({ name, lat: la, lon: lo }))];
  for (const p of all) {
    const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2;
    if (d < bestD) { bestD = d; best = p.name; }
  }
  return best;
}

export function inNepal(lat, lon, pad = 0) {
  return lat >= NEPAL_BBOX.south - pad && lat <= NEPAL_BBOX.north + pad &&
         lon >= NEPAL_BBOX.west - pad && lon <= NEPAL_BBOX.east + pad;
}
