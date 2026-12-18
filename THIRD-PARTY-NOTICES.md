# Third-party notices

Development Modular Improvement Plan uses `@deepseek-ai/dsh-client-ui-primitives@0.3.0-rc.3` components (`Button`,
`Checkbox`, `Input`, `Modal`, `SegmentedControl`, `StateDot`, `Tag`, `Tooltip`, `PluginArtworkDefault`,
`PluginArtworkSubagent`, `IconChevronRightOutlineRegular`, `IconChevronsUpDownOutlineMedium`, `IconCloseOutlineRegular`,
`IconEditOutlineRegular`, `IconPlusOutlineRegular`, `IconRightUpOutlineRegular`, and `IconSearchOutlineRegular`).
Its collapse-all inward chevron icon mirrors `IconChevronsUpDownOutlineMedium` from the same package.
The three-state collection switch adapts the track, thumb, colors, focus ring, and disabled dimming
of `Switch` (`src/client/Switch.tsx`, `Switch.module.css`) and the indeterminate dash of `Checkbox` from that package.
The collection editor's danger buttons follow `.danger` and `.dangerButton`
in `@deepseek-ai/dsh-client-ui-plugin-manager@0.3.0-rc.3` (`src/client/PluginManagerPage.module.css`).
The collection editor and Host use `HIDDEN_BUNDLES`
from `@deepseek-ai/dsh-official-bundles@0.3.0-rc.4` (`src/plugin-manager.ts`).

MIT License

Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy of this software
and associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies
or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE
OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Host configuration schema

The Host artifact bundles `@deepseek-ai/schemastery` 3.19.0 and `@deepseek-ai/cosmokit` 1.9.0.
The MIT license text above also applies to these packages, copyright (c) 2021–present Shigma.
