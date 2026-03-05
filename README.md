# Obsidian Image Copier for Copilot

Copy embedded images from Obsidian markdown files to clipboard for pasting into GitHub Copilot chat.

## Features

- **Parse Obsidian Image Syntax**: Detects `![[image.png]]` wiki-link format
- **Quick Pick Selection**: Choose which image to copy from a list
- **Clipboard Copy**: Copies the actual image (not path) to clipboard
- **Open Copilot Chat**: Automatically opens the chat panel after copying
- **Keyboard Shortcut**: `Ctrl+Shift+I` in any markdown file

## Usage

1. Open a markdown file with embedded images (e.g., `![[Pasted image 20240101.png]]`)
2. Press `Ctrl+Shift+I` or run "Obsidian Images: Copy and Open Copilot Chat" from Command Palette
3. Select the image you want to analyze
4. Paste with `Ctrl+V` in the Copilot chat input
5. Ask your question about the image!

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

- `Obsidian Images: Copy to Clipboard for Copilot` - Copy image only
- `Obsidian Images: Copy and Open Copilot Chat` - Copy and open chat

## Installation

### Development Mode

1. Clone this extension folder
2. Run `npm install`
3. Run `npm run compile`
4. Press `F5` to launch Extension Development Host

### From VSIX

```bash
code --install-extension obsidian-image-copier-0.1.0.vsix
```

## Building

```bash
npm install
npm run compile
npx vsce package
```
