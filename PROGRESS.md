# DevConnect UI upgrade
- [x] P0 Setup · base main, guard in /tmp/ui-guard.sh, 100 axios/BASE_URL lines. Build passed, lint baseline 8 errors and 5 warnings.
- [x] P1 Design tokens
- [x] P2 Navigation and shell
- [x] P3 Auth and static pages
- [x] P4 Discovery card and feed
- [x] P5 Lists and profile
- [x] P6 Project board
- [x] P7 Chat surfaces
- [x] P8 Polish verified · 20 route checks at 360px with local fixtures, six screenshots in /tmp/devconnect-obsidian-screens. Build passed, lint matched baseline.
Guard differences are the Navbar scroll/search UI hooks, new BottomTabBar, and Error’s Home link import. Original effects, handlers, refs and disabled rules matched main.
Cyan appears on the projects statistic and informational badges. Raw color grep also matches translate utilities and the required daisyUI neutral token declaration.
Suggestions
- Wait for user data on direct Memberships loads. Use membershipType when included in list responses for premium rings.
- Encode special characters in Navbar search queries and expose Smart Matches fetch failures in a future logic change.
