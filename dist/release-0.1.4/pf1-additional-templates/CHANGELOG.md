# Changelog

## 0.1.4

- Removed the trapezoid's rotation offset control and wheel offset behavior; trapezoids now follow directional aiming directly.
- Ignored rotation offsets saved on existing trapezoid templates.

## 0.1.3

- Disabled Ctrl/Command + mouse wheel resizing during template placement while retaining rotation and cone-angle controls.

## 0.1.2

- Combined Adjustable Cone with the existing Cone option, with angle controls available for all cones.
- Preserved saved cone angles and support for existing cone templates.

## 0.1.1

- Moved the new shapes into the existing Template Type dropdown on action and measured-template sheets.
- Replaced the separate variant panel with inline fields for the selected shape.
- Hidden circle-only splash/effect controls for crosses, stars, and rings, and line-width controls for trapezoids.
- Made shape changes update the native type and custom variant together, preserving compatible placement settings.
- Fixed legacy splash placement overriding custom shape size and respected native type changes from other editors.

## 0.1.0

- Added adjustable-angle cones, trapezoids, crosses, stars, and rings.
- Added variant controls to action sheets and measured-template configuration.
- Added standalone placement through the Templates toolbar and a macro API.
- Added matching shape highlighting, point tests, and token targeting, including ring holes.
- Preserved Advanced Templates placement and per-template metadata.
