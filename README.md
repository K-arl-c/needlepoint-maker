# Kimbell's Needlepoint Maker

A phone-first website that turns a photo into a needlepoint chart. Paint with your finger, fill areas, replace one colour with another, undo, and save the chart as a PNG with a colour key.

Plain HTML, CSS and JavaScript: `index.html` (page), `style.css` (look, with colours and sizes as variables at the top), `convert.js` (turns the photo into a chart), `chart.js` (draws the grid, symbols and colour names) and `app.js` (everything else). No build step and no server. Photos never leave the device.

## Getting a good chart

- Crop close to the subject, then use **Background > Remove** to tap away what you don't want.
- **Size** sets the finished width and the canvas (holes per inch). Stitches = width x holes, rounded to an odd number. More stitches show more detail.
- **Shading**: Flat gives plain blocks of colour, Some shading adds lighter and darker tones, Detailed keeps the most but is less tidy.
- **Outlines** keeps the dark lines in cartoons as lines one stitch thick. It turns itself on for drawings.
- The red square in the editor and on the saved picture marks the centre stitch. Red arrows at the edges point to its column and row. New charts always have an odd number of stitches each way, so there is an exact middle. A chart made before this may have an even number, so its marked stitch is half a stitch off.
- Press and hold the preview to compare it with the photo.
- The **Outline** tool shows the photo under the chart so you can trace over it.

## Run it locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Put it on GitHub Pages

1. Create a GitHub repo and add these files to the `main` branch, with `index.html` at the top level.
2. Go to **Settings > Pages**.
3. Under **Source**, choose **Deploy from a branch**.
4. Pick **main** and **/ (root)**, then **Save**.

The site appears at `https://<username>.github.io/<repo-name>/` after a minute or two.

## Changing the site later

When you change `style.css` or a `.js` file, also raise the number in `?v=7` in `index.html`. That makes phones fetch the new file instead of an old copy.

## Credits

The font is Barlow Semi Condensed, under the licence in `barlow-LICENSE.txt`.
