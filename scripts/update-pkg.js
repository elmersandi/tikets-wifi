import fs from 'node:fs';

const path = 'package.json';
const pkg = JSON.parse(fs.readFileSync(path, 'utf8'));
pkg.dependencies = pkg.dependencies || {};
pkg.dependencies.dexie = '^4.0.0';
pkg.dependencies['dexie-react-hooks'] = '^1.0.0';
pkg.dependencies['@supabase/supabase-js'] = '^2.39.0';
pkg.dependencies['lucide-react'] = '^0.323.0';
fs.writeFileSync(path, JSON.stringify(pkg, null, 2) + '\n');
console.log('Updated package.json');