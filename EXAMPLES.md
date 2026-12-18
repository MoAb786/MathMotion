# MathMotion example equations

Paste any expression below into the **Equation** field. Every example has been checked with MathMotion's local parser.

## Motion and waves

| Equation | What to look for |
| --- | --- |
| `sin(x - t)` | A sine wave traveling to the right. This is the default preset. |
| `sin(x) * cos(t)` | A standing wave: nodes stay fixed while antinodes oscillate. |
| `cos(2*x + t)` | A shorter-wavelength cosine wave traveling to the left. |
| `sin(x) + sin(2*x + t)/2` | Two harmonics interfering; the shape changes as time advances. |
| `exp(-((x - 2*t)^2))` | A Gaussian pulse moving right at speed 2. The auto-scaled vertical axis keeps the peak readable. |
| `abs(sin(x*t))` | A time-varying absolute-value pattern with moving cusps. |

## Static shapes and singularities

| Equation | What to look for |
| --- | --- |
| `x^2 + 2*x - 1` | A parabola. Time has no effect. |
| `sqrt(abs(x))` | A cusp at the origin; only real values are plotted. |
| `e^(-x^2)` | A bell curve using Euler's number `e`. |
| `tan(x)` | Repeating branches separated by asymptotes; MathMotion breaks the line at discontinuities. |
| `1/(x + 2)` | A pole at `x = -2`. The line breaks instead of drawing a false connection. |

## Logarithms and shorthand syntax

| Equation | Notes |
| --- | --- |
| `ln(x + 2)` | Natural logarithm. Undefined for `x <= -2`, so the curve starts at the vertical asymptote. |
| `log(x + 2)` | Base-10 logarithm. |
| `pi*x` | A straight line with slope π. |
| `2x` | Implicit multiplication is accepted. |
| `sin x` | Function arguments do not require parentheses when unambiguous. |
| `1/2` | Rational constants are accepted. |

## Tips

- Use `t` only when you want the graph to move with time.
- Use the **Horizontal range** slider to zoom out for periodic functions such as `tan(x)`.
- Pause first, then use `←` and `→` to inspect a specific moment frame by frame.
- If an expression is invalid, the status area explains the problem and the previous valid graph remains visible.
- For deeper simulation ideas and the distinction between conceptual visuals and numerical solutions, see [SIMULATION_IDEAS.txt](./SIMULATION_IDEAS.txt).
