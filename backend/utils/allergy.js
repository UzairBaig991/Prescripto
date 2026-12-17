// A safety net that compares medicines with the allergies on file. It knows common
// drug families only, so "no warning" never means a medicine is safe.

const FAMILIES = [
  {
    name: 'penicillin',
    allergy: ['penicillin', 'penicillins', 'amoxicillin', 'amoxil', 'ampicillin', 'augmentin', 'cloxacillin', 'flucloxacillin', 'piperacillin'],
    medicines: ['penicillin', 'amoxicillin', 'amoxycillin', 'amoxil', 'ampicillin', 'ampiclox', 'augmentin', 'coamoxiclav', 'amoxiclav', 'clavulanate', 'cloxacillin', 'flucloxacillin', 'piperacillin', 'tazobactam', 'tazocin'],
  },
  {
    name: 'cephalosporin',
    allergy: ['cephalosporin', 'cephalosporins', 'cefixime', 'ceftriaxone', 'cephalexin', 'cefuroxime'],
    medicines: ['cefixime', 'ceftriaxone', 'cephalexin', 'cefalexin', 'cefuroxime', 'cefaclor', 'cephradine', 'cefradine', 'cefotaxime', 'ceftazidime', 'cefepime', 'cefpodoxime', 'cefadroxil', 'rocephin', 'velosef', 'cefspan'],
  },
  {
    name: 'sulfa',
    allergy: ['sulfa', 'sulpha', 'sulfonamide', 'sulfonamides', 'sulphonamide', 'sulfamethoxazole', 'cotrimoxazole', 'septran', 'bactrim'],
    medicines: ['sulfamethoxazole', 'sulphamethoxazole', 'cotrimoxazole', 'septran', 'bactrim', 'sulfasalazine', 'sulfadiazine', 'sulphadiazine'],
  },
  {
    name: 'aspirin and anti-inflammatory',
    allergy: ['nsaid', 'nsaids', 'aspirin', 'disprin', 'ibuprofen', 'brufen', 'diclofenac', 'naproxen', 'ponstan'],
    medicines: ['aspirin', 'disprin', 'loprin', 'ibuprofen', 'brufen', 'diclofenac', 'voltaren', 'voltral', 'dicloran', 'naproxen', 'synflex', 'mefenamic', 'ponstan', 'ketorolac', 'toradol', 'indomethacin', 'piroxicam', 'meloxicam', 'flurbiprofen', 'ansaid'],
  },
  {
    name: 'quinolone',
    allergy: ['quinolone', 'quinolones', 'ciprofloxacin', 'levofloxacin', 'moxifloxacin'],
    medicines: ['ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'ofloxacin', 'norfloxacin', 'novidat', 'leflox'],
  },
  {
    name: 'macrolide',
    allergy: ['macrolide', 'macrolides', 'erythromycin', 'azithromycin', 'clarithromycin'],
    medicines: ['erythromycin', 'azithromycin', 'clarithromycin', 'klaricid', 'zithromax', 'azomax'],
  },
  {
    name: 'opioid',
    allergy: ['opioid', 'opioids', 'morphine', 'codeine', 'tramadol'],
    medicines: ['morphine', 'codeine', 'tramadol', 'tramal', 'pethidine', 'nalbuphine', 'oxycodone', 'fentanyl'],
  },
  {
    name: 'paracetamol',
    allergy: ['paracetamol', 'panadol', 'acetaminophen'],
    medicines: ['paracetamol', 'panadol', 'acetaminophen', 'calpol'],
  },
];

// Words people write around an allergy that are not the allergy itself.
const FILLER = new Set(
  'allergy allergic allergies known none medicine medicines medication drug drugs tablet tablets capsule syrup injection cream drops severe mild reaction reactions rash with from after before food milk water daily twice days other skin swelling itching when taking some antibiotic antibiotics'.split(' ')
);

// "Co-amoxiclav" and "co amoxiclav" must read the same.
const wordsOf = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/\bco[-\s](amoxiclav|trimoxazole)/g, 'co$1')
    .split(/[^a-z]+/)
    .filter((word) => word.length >= 4);

/** [{ medicine, allergy }] for each prescribed line that may clash. */
export const findAllergyClashes = (allergies, medicines) => {
  const allergic = wordsOf(allergies);
  const direct = new Set(allergic.filter((word) => !FILLER.has(word)));
  const families = FAMILIES.filter((family) => allergic.some((word) => family.allergy.includes(word)));
  const clashes = [];
  for (const medicine of medicines || []) {
    const words = wordsOf(medicine);
    const family = families.find((row) => words.some((word) => row.medicines.includes(word)));
    const match = family?.name || words.find((word) => direct.has(word));
    if (match) clashes.push({ medicine: String(medicine).slice(0, 120), allergy: match });
  }
  return clashes;
};
