/**
 * Generate complete country metadata from GitLab REST Countries API
 * Run: bun run scripts/generateCountryMetadata.js
 */

async function fetchCountryData() {
  console.log('🌍 Fetching country data from GitHub...');

  try {
    const response = await fetch('https://raw.githubusercontent.com/mledoze/countries/master/countries.json');

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const countries = await response.json();
    console.log(`✅ Fetched ${countries.length} countries`);

    return countries;
  } catch (error) {
    console.error('❌ Failed to fetch country data:', error.message);
    process.exit(1);
  }
}

function getContinent(region, subregion) {
  // Map region/subregion to continent code and name
  const continentMap = {
    'Africa': { code: 'AF', name: 'Africa' },
    'Americas': { code: subregion?.includes('North') ? 'NA' : 'SA', name: subregion || 'Americas' },
    'Antarctic': { code: 'AN', name: 'Antarctica' },
    'Asia': { code: 'AS', name: 'Asia' },
    'Europe': { code: 'EU', name: 'Europe' },
    'Oceania': { code: 'OC', name: 'Oceania' }
  };

  if (!region) return { code: null, name: null };

  const continent = continentMap[region];
  if (!continent) return { code: null, name: region };

  return continent;
}

function formatLanguages(languages) {
  if (!languages) return null;

  // Convert languages object to array format
  return Object.entries(languages).map(([code, name]) => ({
    code: code,
    name: name,
    native: name // REST Countries v3.1 doesn't provide native names separately
  })).slice(0, 2); // Limit to 2 main languages like IPStack
}

function generateMetadata(countries) {
  console.log('🔨 Generating metadata...');

  const metadata = {};
  let processed = 0;

  for (const country of countries) {
    const cca2 = country.cca2; // ISO 3166-1 alpha-2 code

    if (!cca2) continue;

    // Get primary currency
    const currencies = country.currencies ? Object.entries(country.currencies) : [];
    const primaryCurrency = currencies.length > 0 ? currencies[0] : null;

    // Get calling code (IDD)
    const callingCode = country.idd?.root
      ? (country.idd.root + (country.idd.suffixes?.[0] || '')).replace('+', '')
      : null;

    // Get continent data
    const continent = getContinent(country.region, country.subregion);

    metadata[cca2] = {
      country_name: country.name.common,
      country_code_iso3: country.cca3,
      capital: country.capital?.[0] || null,
      tld: country.tld?.[0] || null,
      continent_code: continent.code,
      continent_name: continent.name,
      in_eu: country.region === 'Europe' && (country.subregion === 'European Union' ||
             ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
              'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
              'SI', 'ES', 'SE'].includes(cca2)),
      calling_code: callingCode,
      currency: primaryCurrency ? primaryCurrency[0] : null,
      currency_name: primaryCurrency ? primaryCurrency[1].name : null,
      currency_plural: primaryCurrency ? `${primaryCurrency[1].name}s` : null,
      currency_symbol: primaryCurrency ? primaryCurrency[1].symbol : null,
      currency_symbol_native: primaryCurrency ? primaryCurrency[1].symbol : null,
      languages: formatLanguages(country.languages),
      country_flag: `https://assets.ipstack.com/flags/${cca2.toLowerCase()}.svg`,
      country_flag_emoji: country.flag || null,
      country_flag_emoji_unicode: country.flag
        ? Array.from(country.flag).map(char =>
            'U+' + char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')
          ).join(' ')
        : null,
      country_area: country.area || null,
      country_population: country.population || null,
      geoname_id: country.geoname_id || null, // Not available in REST Countries API
    };

    processed++;
  }

  console.log(`✅ Processed ${processed} countries`);
  return metadata;
}

function generateCode(metadata) {
  console.log('📝 Generating JavaScript code...');

  const code = `/**
 * Country metadata including currency, languages, calling codes, etc.
 * Auto-generated from REST Countries API (https://restcountries.com)
 * Generated on: ${new Date().toISOString()}
 */

export const countryMetadata = ${JSON.stringify(metadata, null, 2)};

/**
 * Get country metadata by country code
 */
export function getCountryMetadata(countryCode) {
  if (!countryCode) return null;
  return countryMetadata[countryCode.toUpperCase()] || null;
}

/**
 * Get continent code from continent name
 */
export function getContinentCode(continentName) {
  const continentMap = {
    'Africa': 'AF',
    'Antarctica': 'AN',
    'Asia': 'AS',
    'Europe': 'EU',
    'North America': 'NA',
    'South America': 'SA',
    'Oceania': 'OC'
  };
  return continentMap[continentName] || null;
}
`;

  return code;
}

async function main() {
  console.log('🚀 Starting country metadata generation...\n');

  // Fetch country data
  const countries = await fetchCountryData();

  // Generate metadata
  const metadata = generateMetadata(countries);

  // Generate code
  const code = generateCode(metadata);

  // Write to file
  const outputPath = './src/data/countryMetadata.js';
  await Bun.write(outputPath, code);

  console.log(`\n✅ Country metadata generated successfully!`);
  console.log(`📁 Output: ${outputPath}`);
  console.log(`📊 Total countries: ${Object.keys(metadata).length}`);
}

main();
