import { haversineKm } from './geo';

/** Towns on the main north-India fog-belt highways, used to name stretches of road. */
export const TOWNS: { name: string; hi: string; lat: number; lon: number }[] = [
  { name: 'Delhi', hi: 'दिल्ली', lat: 28.61, lon: 77.21 },
  { name: 'Noida', hi: 'नोएडा', lat: 28.54, lon: 77.39 },
  { name: 'Greater Noida', hi: 'ग्रेटर नोएडा', lat: 28.47, lon: 77.5 },
  { name: 'Jewar', hi: 'जेवर', lat: 28.13, lon: 77.55 },
  { name: 'Faridabad', hi: 'फरीदाबाद', lat: 28.41, lon: 77.32 },
  { name: 'Palwal', hi: 'पलवल', lat: 28.14, lon: 77.33 },
  { name: 'Kosi Kalan', hi: 'कोसी कलां', lat: 27.79, lon: 77.44 },
  { name: 'Mathura', hi: 'मथुरा', lat: 27.49, lon: 77.67 },
  { name: 'Aligarh', hi: 'अलीगढ़', lat: 27.88, lon: 78.08 },
  { name: 'Agra', hi: 'आगरा', lat: 27.18, lon: 78.01 },
  { name: 'Bharatpur', hi: 'भरतपुर', lat: 27.22, lon: 77.49 },
  { name: 'Firozabad', hi: 'फ़िरोज़ाबाद', lat: 27.15, lon: 78.4 },
  { name: 'Mainpuri', hi: 'मैनपुरी', lat: 27.23, lon: 79.02 },
  { name: 'Etawah', hi: 'इटावा', lat: 26.78, lon: 79.02 },
  { name: 'Kannauj', hi: 'कन्नौज', lat: 27.05, lon: 79.92 },
  { name: 'Kanpur', hi: 'कानपुर', lat: 26.45, lon: 80.33 },
  { name: 'Unnao', hi: 'उन्नाव', lat: 26.55, lon: 80.49 },
  { name: 'Lucknow', hi: 'लखनऊ', lat: 26.85, lon: 80.95 },
  { name: 'Barabanki', hi: 'बाराबंकी', lat: 26.93, lon: 81.19 },
  { name: 'Ayodhya', hi: 'अयोध्या', lat: 26.8, lon: 82.2 },
  { name: 'Prayagraj', hi: 'प्रयागराज', lat: 25.44, lon: 81.85 },
  { name: 'Varanasi', hi: 'वाराणसी', lat: 25.32, lon: 83.01 },
  { name: 'Gorakhpur', hi: 'गोरखपुर', lat: 26.76, lon: 83.37 },
  { name: 'Patna', hi: 'पटना', lat: 25.59, lon: 85.14 },
  { name: 'Hapur', hi: 'हापुड़', lat: 28.73, lon: 77.78 },
  { name: 'Moradabad', hi: 'मुरादाबाद', lat: 28.84, lon: 78.77 },
  { name: 'Bareilly', hi: 'बरेली', lat: 28.37, lon: 79.43 },
  { name: 'Meerut', hi: 'मेरठ', lat: 28.98, lon: 77.71 },
  { name: 'Muzaffarnagar', hi: 'मुज़फ़्फ़रनगर', lat: 29.47, lon: 77.7 },
  { name: 'Roorkee', hi: 'रुड़की', lat: 29.85, lon: 77.89 },
  { name: 'Haridwar', hi: 'हरिद्वार', lat: 29.95, lon: 78.16 },
  { name: 'Dehradun', hi: 'देहरादून', lat: 30.32, lon: 78.03 },
  { name: 'Saharanpur', hi: 'सहारनपुर', lat: 29.96, lon: 77.55 },
  { name: 'Sonipat', hi: 'सोनीपत', lat: 28.99, lon: 77.02 },
  { name: 'Panipat', hi: 'पानीपत', lat: 29.39, lon: 76.97 },
  { name: 'Karnal', hi: 'करनाल', lat: 29.69, lon: 76.99 },
  { name: 'Kurukshetra', hi: 'कुरुक्षेत्र', lat: 29.97, lon: 76.88 },
  { name: 'Ambala', hi: 'अंबाला', lat: 30.38, lon: 76.78 },
  { name: 'Chandigarh', hi: 'चंडीगढ़', lat: 30.73, lon: 76.78 },
  { name: 'Rajpura', hi: 'राजपुरा', lat: 30.48, lon: 76.59 },
  { name: 'Patiala', hi: 'पटियाला', lat: 30.34, lon: 76.39 },
  { name: 'Ludhiana', hi: 'लुधियाना', lat: 30.9, lon: 75.86 },
  { name: 'Phagwara', hi: 'फगवाड़ा', lat: 31.22, lon: 75.77 },
  { name: 'Jalandhar', hi: 'जालंधर', lat: 31.33, lon: 75.58 },
  { name: 'Amritsar', hi: 'अमृतसर', lat: 31.63, lon: 74.87 },
  { name: 'Pathankot', hi: 'पठानकोट', lat: 32.27, lon: 75.65 },
  { name: 'Jammu', hi: 'जम्मू', lat: 32.73, lon: 74.86 },
  { name: 'Bathinda', hi: 'बठिंडा', lat: 30.21, lon: 74.95 },
  { name: 'Gurugram', hi: 'गुरुग्राम', lat: 28.46, lon: 77.03 },
  { name: 'Rewari', hi: 'रेवाड़ी', lat: 28.2, lon: 76.62 },
  { name: 'Rohtak', hi: 'रोहतक', lat: 28.9, lon: 76.61 },
  { name: 'Hisar', hi: 'हिसार', lat: 29.15, lon: 75.72 },
  { name: 'Alwar', hi: 'अलवर', lat: 27.55, lon: 76.6 },
  { name: 'Jaipur', hi: 'जयपुर', lat: 26.91, lon: 75.79 },
  { name: 'Gwalior', hi: 'ग्वालियर', lat: 26.22, lon: 78.18 },
  { name: 'Jhansi', hi: 'झांसी', lat: 25.45, lon: 78.57 },
];

export interface NearestTown {
  name: string;
  hi: string;
  km: number;
}

/** Nearest known town within `withinKm`, or null. */
export function nearestTown(lat: number, lon: number, withinKm = 30): NearestTown | null {
  let best: NearestTown | null = null;
  for (const t of TOWNS) {
    const d = haversineKm(lat, lon, t.lat, t.lon);
    if (d <= withinKm && (!best || d < best.km)) best = { name: t.name, hi: t.hi, km: d };
  }
  return best;
}
