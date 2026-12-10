import re
import os
import glob

def extract_keys_from_zod(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except:
        return set()
    
    match = re.search(r'const\s+\w+Schema\s*=\s*z\.object\(\{(.*?)\}\);', content, re.DOTALL)
    if not match:
        return set()
    
    block = match.group(1)
    keys = set()
    for line in block.split('\n'):
        line = line.strip()
        if not line or line.startswith('//'): continue
        k_match = re.match(r'^([a-zA-Z0-9_]+)\s*:', line)
        if k_match:
            keys.add(k_match.group(1))
    return keys

def extract_keys_from_schema(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except:
        return {}
    
    tables = {}
    for match in re.finditer(r'export\s+const\s+(\w+)\s*=\s*sqliteTable\([^,]+,\s*\{(.*?)\}\);', content, re.DOTALL):
        table_name = match.group(1)
        block = match.group(2)
        keys = set()
        for line in block.split('\n'):
            line = line.strip()
            if not line or line.startswith('//'): continue
            k_match = re.match(r'^([a-zA-Z0-9_]+)\s*:', line)
            if k_match:
                keys.add(k_match.group(1))
        tables[table_name] = keys
    return tables

def extract_keys_from_mapRow(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except:
        return {}
    
    maps = {}
    for match in re.finditer(r'export\s+function\s+map(\w+)Row\([^\)]+\)\s*\{(.*?)\n\}', content, re.DOTALL):
        entity = match.group(1)
        block = match.group(2)
        # simplistic parsing for return { ... }
        ret_match = re.search(r'return\s*\{(.*?)\};', block, re.DOTALL)
        if ret_match:
            keys = set()
            for line in ret_match.group(1).split('\n'):
                line = line.strip()
                if not line or line.startswith('//') or line.startswith('...'): continue
                k_match = re.match(r'^([a-zA-Z0-9_]+)\s*:', line)
                if k_match:
                    keys.add(k_match.group(1))
                else:
                    k_match_2 = re.match(r'^([a-zA-Z0-9_]+),?', line)
                    if k_match_2:
                        keys.add(k_match_2.group(1))
            maps[entity] = keys
    return maps

def analyze_lane(validator_file, entity, table_name, schema_tables, map_row_tables):
    print(f"--- Analyzing {entity} Lane ---")
    zod_keys = extract_keys_from_zod(validator_file)
    schema_keys = schema_tables.get(table_name, set())
    map_keys = map_row_tables.get(entity, set())
    
    print(f"Zod Keys ({len(zod_keys)}): {sorted(list(zod_keys))}")
    print(f"Schema Keys ({len(schema_keys)}): {sorted(list(schema_keys))}")
    
    orphans = zod_keys - schema_keys
    orphans = {o for o in orphans if not o.startswith('_') and o not in ['notes', 'sourceSystem']}
    if orphans:
        print(f"WARNING: Orphaned Zod fields (not in DB schema): {orphans}")
        
    print()

def main():
    schema_tables = extract_keys_from_schema('src/db/schema.ts')
    map_row_tables = extract_keys_from_mapRow('src/db/mapRow.ts')
    
    lanes = [
        ('src/lib/import/validators/clientSchema.ts', 'Client', 'clients'),
        ('src/lib/import/validators/policySchema.ts', 'Policy', 'policies'),
        ('src/lib/import/validators/transactionSchema.ts', 'Transaction', 'transactions'),
        ('src/lib/import/validators/claimSchema.ts', 'Claim', 'claims'),
        ('src/lib/import/validators/commissionSchema.ts', 'Commission', 'commissions'),
    ]
    
    for val_file, entity, table_name in lanes:
        analyze_lane(val_file, entity, table_name, schema_tables, map_row_tables)
        
    print("--- Done ---")

if __name__ == '__main__':
    main()
