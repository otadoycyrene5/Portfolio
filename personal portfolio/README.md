# Cyrene Otadoy - Personal Portfolio

A static HTML, CSS, and vanilla JavaScript portfolio with a pink glassmorphism design. No build step, package installation, or backend is required.

## Folder structure

```text
personal-portfolio/
  frontend/
    index.html
    css/style.css
    js/script.js
    assest/cyrene.jpg
  .gitignore
  README.md
```

The existing `assest` folder contains the local profile photo. There is currently no backend, API, or database.

## Open locally

Open `frontend/index.html` in your browser, or serve the `frontend` folder with an existing static server such as your editor's Live Server extension.

For static hosting, choose `frontend` as the publish directory. No build command is required.

## Editing

- Edit content and inline SVG icons in `frontend/index.html`.
- Edit the layout, theme, responsive styles, and CSS animations in `frontend/css/style.css`.
- Edit navigation highlighting and project dialog interactions in `frontend/js/script.js`.

HTML paths are relative to `frontend/index.html`; CSS paths are relative to `frontend/css/style.css`. Keep the existing photo path unchanged.

## Animations and accessibility

CSS supplies a 350ms hero fade and one-time 350ms content fades triggered by Intersection Observer, plus 250ms dialog and hover transitions. Headings, cards, and other content fade when 15% enters the viewport. Content stays stationary, with no stagger or hidden waiting state. Returning to a content block does not restart its entrance. Reduced-motion preferences disable entrance and dialog animations. Navigation uses native anchors and smooth scrolling with an offset measured from the navigation bar.

Project details use a native dialog with Close, Escape, focus restoration, and background scroll locking. Without JavaScript, project descriptions and feature tags remain visible on the original cards.

## External resources

DM Sans and Space Grotesk load from Google Fonts and require an internet connection. Icons are inline SVG, the portrait is local, and project previews are HTML/CSS illustrations. No animation libraries or runtime packages are required.

## Quick verification

After editing, check desktop, tablet, and mobile layouts; navigation clearance; stable content while scrolling; hover effects; all project dialogs and links; reduced motion; and the JavaScript-disabled fallback. Check the console for errors and verify that local images, CSS, and JavaScript load.
