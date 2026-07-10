# Transformation operation reference

Every transformation is a typed AST node with an `op` discriminator. Nodes may read only the current row, contract literals, and embedded lookup tables.

| Operations | Purpose | Reversibility guidance |
|---|---|---|
| `field`, `literal`, `identity`, `rename` | Read or pass through a value | Usually full |
| `cast`, `trim`, `uppercase`, `lowercase`, `title_case` | Normalize representation | Partial when information is lost |
| `null_normalize`, `default`, `conditional_default`, `coalesce` | Resolve missing values | Partial or none |
| `concatenate`, `split`, `substring` | Compose or select text | Depends on delimiter and retained input |
| `regex_extract`, `regex_replace` | Declarative text matching | Usually partial; unsafe regex shapes rejected |
| `lookup` | Closed enum or user table lookup | Partial unless one-to-one |
| `parse_date`, `format_date`, `timezone_convert` | Deterministic date/time normalization | Full when source precision and timezone are retained |
| `parse_decimal`, `parse_currency`, `currency_to_minor` | Exact decimal and fixed currency conversion | Currency-to-minor is lossy when rounding occurs |
| `unit_convert` | Fixed unit conversion within a unit family | Full for exact factors |
| `arithmetic` | Exact add, subtract, multiply, or divide | Depends on expression |
| `boolean_normalize` | Reviewed truthy/falsey sets | Partial |
| `conditional`, `expression` | Bounded branching and safe operators | Depends on branch |
| `nested_object` | Construct nested target values | Full |

Runtime limits default to 1,000 evaluated nodes, depth 50, and 100,000 characters for regex input. Division by zero, unknown lookup values configured as `reject`, incompatible units, impossible dates, malformed currency, and resource exhaustion are typed failures. No operation can execute JavaScript, shell, SQL, Python, a file read, or a network call.
