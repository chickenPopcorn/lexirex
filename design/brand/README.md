# Talesaurus web artwork

![Talesaurus wordmark](wordmark-320.png)

The Practice menu uses [reading Rex](reader-256.png) with round glasses and a lightning scar. The [transparent master](reader.png) is a built-in ImageGen edit of the original book illustration using the [reader prompt](reader-prompt.txt).

Use the single green Rex silhouette for the app icons and wordmark. Its open smile, small tooth and rounded snout are the identifying features. The texture comes from the watercolor pigment. Keep the word cards unbranded.

| File | Use |
| --- | --- |
| favicon.ico | 16, 32 and 48 px browser icons in one file |
| favicon-*.png | Transparent head at 16, 32, 48 and 64 px |
| apple-touch-icon.png | Opaque 180 px icon |
| icon-*.png | Standard 192 and 512 px app icons |
| maskable-*.png | Padded 192 and 512 px icons for adaptive masks |
| talesaurus-*.png | Transparent mark at 64, 128, 256, 512 and 1024 px |
| wordmark-*.png | Transparent EB Garamond lockup at 160, 320, 640 and 960 px wide |

Copy the icon files and site.webmanifest beside the web entry point. Include the snippet in head.html in the page head. Change start_url if the entry point differs. The manifest supplies icon metadata only.

The [original prompt](prompt.txt) was rendered using built-in ImageGen. All icon sizes use that artwork. The name is set with EB Garamond Regular. The lockup reuses the transparent mark, so a name change needs no new artwork.
