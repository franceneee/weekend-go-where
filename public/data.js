// Approximate MRT area centres, not transit routing data.
export const areas = {
  'Jurong East': [1.333, 103.742],
  Tampines: [1.354, 103.945],
  Woodlands: [1.437, 103.786],
  Punggol: [1.405, 103.902],
  Sengkang: [1.392, 103.895],
  Bishan: [1.351, 103.849],
  'Ang Mo Kio': [1.37, 103.849],
  Serangoon: [1.35, 103.874],
  'Paya Lebar': [1.318, 103.893],
  Bedok: [1.324, 103.93],
  'Pasir Ris': [1.373, 103.949],
  Clementi: [1.315, 103.765],
  'Buona Vista': [1.307, 103.79],
  'Holland Village': [1.312, 103.796],
  'Botanic Gardens': [1.322, 103.815],
  Orchard: [1.304, 103.832],
  'Dhoby Ghaut': [1.299, 103.845],
  'City Hall': [1.293, 103.852],
  Bugis: [1.3, 103.856],
  Bayfront: [1.281, 103.859],
  HarbourFront: [1.265, 103.821],
  Chinatown: [1.285, 103.844],
  'Toa Payoh': [1.333, 103.847],
  Yishun: [1.429, 103.835],
  'Bukit Panjang': [1.379, 103.762],
  Promenade: [1.293, 103.861],
};

export const evergreen = [
  {
    id: 'gardens',
    title: 'A slow wander beneath the Supertrees',
    area: 'Bayfront',
    kind: 'nature',
    indoor: false,
    price: 0,
    cost: 'Free outdoors',
    detail: 'Explore the outdoor gardens and waterfront. Ticketed conservatories are separate.',
    url: 'https://www.gardensbythebay.com.sg/en/things-to-do.html',
    image:
      'https://images.unsplash.com/photo-1727880676753-9ba90268d3ce?auto=format&fit=crop&fm=jpg&q=85&w=600',
    tag: 'FRESH AIR',
  },
  {
    id: 'gallery',
    title: 'An afternoon of art at the Gallery',
    area: 'City Hall',
    kind: 'art',
    indoor: true,
    price: null,
    cost: 'Check admission',
    detail:
      'Take your time with the art. Admission varies by residency and exhibition; check current galleries before visiting.',
    url: 'https://www.nationalgallery.sg/sg/en/visit/visitor-information.html',
    tile: 'ART',
    subtitle: 'TAKE IT SLOW',
    tag: 'INDOOR ESCAPE',
  },
];

// Manually verified against the organiser on 2 October 2026; not a web-search result.
export const verifiedEvents = [
  {
    id: 'verified-joo-chiat-street-social-2026',
    title: 'Joo Chiat Street Social — Car-Free Day',
    area: null,
    kind: 'market',
    indoor: false,
    price: 0,
    cost: 'Free entry',
    date: '2026-10-03',
    end: '2026-10-03',
    detail:
      '3 October, 3:30–9:30pm SGT. Joo Chiat Road, between East Coast Road and Dunman Road. Music, food, wellness and pet activities. Entry is free; purchases and individual activities may cost extra. Manually verified with the organiser on 2 October.',
    url: 'https://www.kjcba.sg/joochiatstreetsocial/',
    tile: 'JOO',
    subtitle: 'STREET SOCIAL',
    tag: 'VERIFIED EVENT',
  },
];
