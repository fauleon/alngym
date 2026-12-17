# Transparent brand assets

Created with the built-in image_gen tool from ../../../../Gemini_Generated_Image.jpeg.

Full-logo prompt: Remove only the black background, including open spaces inside the emblem and around lettering. Preserve the silver and lime metallic A with dumbbell, ALN GYM lettering, underline, proportions and materials. Output a tightly framed horizontal logo on true transparent alpha, without a backdrop.

App-icon prompt: Isolate only the large silver and lime A-shaped emblem with the dumbbell. Remove ALN GYM lettering and underline. Preserve the design, use true transparent alpha including internal gaps, clean edges, and center the complete A in a square with transparent margin. No tile, backdrop or text.

Run npm run assets in frontend to regenerate the production assets. Normal web and PWA icons preserve alpha. Apple touch and maskable icons use a light neutral base to avoid operating-system black fills. v2 filenames invalidate previous icon references.
