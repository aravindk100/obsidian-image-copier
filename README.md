# Obsidian Image Copier for Copilot

Copy embedded images from Obsidian markdown files to clipboard for pasting into GitHub Copilot chat. Supports combining multiple images into a single composite image.

## Features

- **Parse Obsidian Image Syntax**: Detects `![[image.png]]` wiki-link format and standard `![](path)` syntax
- **Single Image Copy**: Quick pick to select and copy one image (`Ctrl+Shift+I`)
- **Multi-Image Combine**: Select multiple images and combine them vertically into one composite (`Ctrl+Shift+Alt+I`)
- **Clipboard Copy**: Copies the actual image (not path) to clipboard using PowerShell
- **Image Stitching**: Uses System.Drawing to vertically stitch multiple images together
- **Open Copilot Chat**: Automatically opens the chat panel after copying

## Usage

### Single Image
1. Open a markdown file with embedded images (e.g., `![[Pasted image 20240101.png]]`)
2. Press `Ctrl+Shift+I` or run "Obsidian Images: Copy and Open Copilot Chat" from Command Palette
3. Select the image you want to analyze
4. Paste with `Ctrl+V` in the Copilot chat input
5. Ask your question about the image!

### Multiple Images (Combined)
1. Open a markdown file with multiple embedded images
2. Press `Ctrl+Shift+Alt+I` or run "Obsidian Images: Copy All Images" from Command Palette
3. Select multiple images using checkboxes, then click "OK"
4. Images are combined vertically into a single composite image
5. Paste with `Ctrl+V` in Copilot chat to analyze all images at once

## Configuration

| Setting | Description | Default |
|---------|-------------|---------|
| `obsidianImageCopier.attachmentsFolder` | Relative path to attachments folder | `Attachments` |
| `obsidianImageCopier.showPreview` | Show image preview in quick pick | `true` |
| `obsidianImageCopier.autoOpenChat` | Auto-open Copilot chat after copying | `true` |

## Requirements

- Windows (uses PowerShell for clipboard operations)
- GitHub Copilot extension installed

## Commands

| Command | Shortcut | Description |
|---------|----------|-------------|
| `Obsidian Images: Copy to Clipboard for Copilot` | `Ctrl+Shift+I` | Copy single image |
| `Obsidian Images: Copy and Open Copilot Chat` | - | Copy and open chat |
| `Obsidian Images: Copy All Images` | `Ctrl+Shift+Alt+I` | Multi-select, combine, and copy |

## How Image Combining Works

When you select multiple images, the extension:
1. Loads each image using PowerShell and System.Drawing
2. Calculates total height (sum of all heights) and max width
3. Creates a new bitmap canvas
4. Draws each image vertically, one below the other
5. Copies the combined image to clipboard

This allows you to paste all images as a single composite into Copilot chat.

## Installation

### Development Mode

1. Clone this extension folder
2. Run `npm install`
3. Run `npm run compile`
4. Press `F5` to launch Extension Development Host

### From VSIX

```bash
code --install-extension obsidian-image-copier-0.2.1.vsix
```

## Building

```bash
npm install
npm run compile
npx vsce package
```
