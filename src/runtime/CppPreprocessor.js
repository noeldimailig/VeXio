/**
 * Preprocesses user-defined C++ `struct` and `class` definitions so JSCPP
 * can instantiate objects, access fields via `.` and `->`, use pointers,
 * and call member methods.
 */
export function preprocessArduinoCpp(inoCode) {
    // 1. Normalize `LiquidCrystal lcd(12, 11, 5, 4, 3, 2);` -> `LiquidCrystal lcd = LiquidCrystal(12, 11, 5, 4, 3, 2);`
    let code = inoCode.replace(
        /(\bLiquidCrystal\s+\w+)\s*\(([^)]+)\)\s*;/g,
        '$1 = LiquidCrystal($2);'
    );

    const userTypes = []; // { name, fields: [{ type, name }], methods: [{ retType, name, params, body }] }

    // 2. Extract `struct Name { ... };` and `class Name { ... };` blocks
    code = code.replace(
        /\b(struct|class)\s+([A-Za-z_]\w*)\s*\{([\s\S]*?)\}\s*;/g,
        (_, kind, typeName, body) => {
            const cleanedBody = body.replace(/\b(public|private|protected)\s*:/g, '');
            const fields = [];
            const methods = [];

            // Match member methods: `retType methodName(params) { body }`
            const bodyWithoutMethods = cleanedBody.replace(
                /([A-Za-z_][\w\s\*&]*?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{([\s\S]*?)\}/g,
                (__, retType, methodName, params, methodBody) => {
                    methods.push({
                        retType: retType.trim(),
                        name: methodName.trim(),
                        params: params.trim(),
                        body: methodBody,
                    });
                    return '';
                }
            );

            // Match member fields: `type field1, field2;` or `type field;`
            for (const stmt of bodyWithoutMethods.split(';')) {
                const trimmed = stmt.trim();
                if (!trimmed) continue;
                const match = trimmed.match(/^([A-Za-z_][\w\s\*]*?)\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)$/);
                if (match) {
                    const fieldType = match[1].trim();
                    for (const varName of match[2].split(',')) {
                        fields.push({ type: fieldType, name: varName.trim() });
                    }
                }
            }

            userTypes.push({ name: typeName, fields, methods });

            // Emit rewritten C++ helper methods taking `TypeName _this` (shared reference in JSCPP)
            const fieldNames = new Set(fields.map((f) => f.name));
            return methods
                .map((m) => {
                    let rewrittenBody = m.body;
                    for (const fName of fieldNames) {
                        const fieldRegex = new RegExp(`(?<![.\\w>])\\b${fName}\\b(?!\\s*\\()`, 'g');
                        rewrittenBody = rewrittenBody.replace(fieldRegex, `(_this.${fName})`);
                    }
                    const thisParam = `${typeName} _this${m.params ? `, ${m.params}` : ''}`;
                    return `${m.retType} __${typeName}_${m.name}(${thisParam}) {${rewrittenBody}}`;
                })
                .join('\n');
        }
    );

    // 3. Lower user-type initializers, pointers (`Type* p = &x` -> `Type p = x`), `->`, and method calls
    for (const t of userTypes) {
        // Brace-enclosed struct initializers: `SensorCfg cfg = { 7, 210 };`
        const initRegex = new RegExp(
            `\\b${t.name}\\s+([A-Za-z_]\\w*)\\s*=\\s*\\{([^}]*)\\}\\s*;`,
            'g'
        );
        code = code.replace(initRegex, (_, varName, valuesStr) => {
            const vals = valuesStr.split(',').map((v) => v.trim()).filter(Boolean);
            const assignments = vals
                .map((val, idx) => (t.fields[idx] ? `${varName}.${t.fields[idx].name} = ${val};` : ''))
                .join(' ');
            return `${t.name} ${varName}; ${assignments}`;
        });

        // Pointer declarations & parameters: `SensorCfg* ptr` -> `SensorCfg ptr`
        const ptrDeclRegex = new RegExp(`\\b${t.name}\\s*\\*\\s*([A-Za-z_]\\w*)`, 'g');
        code = code.replace(ptrDeclRegex, `${t.name} $1`);

        // Address-of on user-type variables: `&cfg` -> `cfg` (shared reference in JSCPP)
        // Find all variable names declared as `t.name`
        const varNames = new Set();
        const varDeclRegex = new RegExp(`\\b${t.name}\\s+([A-Za-z_]\\w*)`, 'g');
        let mVar;
        while ((mVar = varDeclRegex.exec(code)) !== null) {
            varNames.add(mVar[1]);
        }
        for (const vName of varNames) {
            const addrRegex = new RegExp(`&\\s*\\b${vName}\\b`, 'g');
            code = code.replace(addrRegex, vName);

            // Rewrite `ptr->field` -> `ptr.field`
            const arrowFieldRegex = new RegExp(`\\b${vName}->([A-Za-z_]\\w*)`, 'g');
            code = code.replace(arrowFieldRegex, `${vName}.$1`);
        }

        // Rewrite method calls: `obj.method(args)` -> `__TypeName_method(obj, args)`
        for (const m of t.methods) {
            const dotCallRegex = new RegExp(`\\b([A-Za-z_]\\w*)\\.${m.name}\\s*\\(([^)]*)\\)`, 'g');
            code = code.replace(dotCallRegex, (_, objName, args) => {
                const argList = args.trim() ? `${objName}, ${args}` : `${objName}`;
                return `__${t.name}_${m.name}(${argList})`;
            });
        }
    }

    const fullCpp = `
#define byte unsigned char
#define boolean bool
#define uint8_t unsigned char
#define int8_t char
#define uint16_t unsigned short
#define int16_t short
#define uint32_t unsigned long
#define int32_t long
#include <Arduino.h>
${code}
int main() {
  setup();
  loop();
  return 0;
}
`;

    return { fullCpp, userTypes };
}

/**
 * Registers extracted user `struct` and `class` types inside JSCPP's runtime.
 */
export function registerUserTypesInJSCPP(rt, userTypes = []) {
    const resolveType = (typeStr) => {
        const clean = typeStr.replace(/\s+/g, ' ').trim();
        if (clean === 'int' || clean === 'short' || clean === 'int16_t') return rt.intTypeLiteral;
        if (clean === 'long' || clean === 'int32_t') return rt.longTypeLiteral;
        if (clean === 'unsigned int' || clean === 'uint16_t' || clean === 'unsigned long' || clean === 'uint32_t') {
            return rt.primitiveType('unsigned int') || rt.longTypeLiteral;
        }
        if (clean === 'char' || clean === 'int8_t' || clean === 'byte' || clean === 'uint8_t' || clean === 'unsigned char') {
            return rt.charTypeLiteral;
        }
        if (clean === 'float') return rt.floatTypeLiteral;
        if (clean === 'double') return rt.doubleTypeLiteral;
        if (clean === 'bool' || clean === 'boolean') return rt.boolTypeLiteral;
        return rt.intTypeLiteral;
    };

    for (const t of userTypes) {
        const memberDefs = t.fields.map((f) => {
            const fType = resolveType(f.type);
            return {
                name: f.name,
                type: fType,
                initialize: (runtime) =>
                    runtime.val(fType, fType === runtime.boolTypeLiteral ? false : 0, true),
            };
        });
        rt.newClass(t.name, memberDefs);
    }
}