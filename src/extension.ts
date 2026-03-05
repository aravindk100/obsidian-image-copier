import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Regex to match Obsidian wiki-link image syntax: ![[image.png]]
const OBSIDIAN_IMAGE_REGEX = /!\[\[([^\]]+\.(png|jpg|jpeg|gif|webp|bmp))\]\]/gi;

// Regex to match standard markdown image syntax: ![alt](path)
const MARKDOWN_IMAGE_REGEX = /!\[([^\]]*)\]\(([^)]+\.(png|jpg|jpeg|gif|webp|bmp))\)/gi;

interface ImageReference {
    fullMatch: string;
    imageName: string;
    line: number;
    column: number;
}

export function activate(context: vscode.ExtensionContext) {
    console.log('Obsidian Image Copier is now active');

    // Register commands
    const copyImageCmd = vscode.commands.registerCommand(
        'obsidian-image-copier.copyImageToClipboard',
        () => copyImageToClipboard(false)
    );

    const copyAndOpenChatCmd = vscode.commands.registerCommand(
        'obsidian-image-copier.copyAndOpenChat',
        () => copyImageToClipboard(true)
    );

    const copyAllImagesCmd = vscode.commands.registerCommand(
        'obsidian-image-copier.copyAllImages',
        () => copyAllImagesToClipboard(true)
    );

    context.subscriptions.push(copyImageCmd, copyAndOpenChatCmd, copyAllImagesCmd);
}

async function copyImageToClipboard(openChat: boolean): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
    }

    if (editor.document.languageId !== 'markdown') {
        vscode.window.showWarningMessage('This command only works with Markdown files');
        return;
    }

    const document = editor.document;
    const text = document.getText();
    
    // Find all image references in the document
    const imageRefs = findImageReferences(text, document);
    
    if (imageRefs.length === 0) {
        vscode.window.showInformationMessage('No embedded images found in this document');
        return;
    }

    // Get configuration
    const config = vscode.workspace.getConfiguration('obsidianImageCopier');
    const attachmentsFolder = config.get<string>('attachmentsFolder', 'Attachments');
    const autoOpenChat = config.get<boolean>('autoOpenChat', true);

    // Resolve workspace root
    const workspaceRoot = getWorkspaceRoot(document.uri);
    if (!workspaceRoot) {
        vscode.window.showErrorMessage('Could not determine workspace root');
        return;
    }

    // Build quick pick items
    const items: vscode.QuickPickItem[] = [];
    const imageMap = new Map<string, string>(); // label -> full path

    for (const ref of imageRefs) {
        const imagePath = resolveImagePath(ref.imageName, workspaceRoot, attachmentsFolder, document.uri);
        if (imagePath && fs.existsSync(imagePath)) {
            const label = ref.imageName;
            const description = `Line ${ref.line + 1}`;
            items.push({ label, description });
            imageMap.set(label, imagePath);
        } else {
            items.push({ 
                label: ref.imageName, 
                description: `Line ${ref.line + 1} (⚠️ not found)`,
            });
        }
    }

    // Show quick pick
    const selection = await vscode.window.showQuickPick(items, {
        placeHolder: 'Select an image to copy to clipboard',
        canPickMany: false,
        title: 'Obsidian Images'
    });

    if (!selection) {
        return; // User cancelled
    }

    const selectedPath = imageMap.get(selection.label);
    if (!selectedPath) {
        vscode.window.showErrorMessage(`Image not found: ${selection.label}`);
        return;
    }

    // Copy image to clipboard using PowerShell
    try {
        await copyImageToClipboardNative(selectedPath);
        vscode.window.showInformationMessage(`📋 Image copied: ${selection.label}. Paste with Ctrl+V in chat.`);

        // Open Copilot chat if configured
        if (openChat && autoOpenChat) {
            await vscode.commands.executeCommand('workbench.action.chat.open');
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to copy image: ${error}`);
    }
}

function findImageReferences(text: string, document: vscode.TextDocument): ImageReference[] {
    const refs: ImageReference[] = [];
    const lines = text.split('\n');

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const line = lines[lineIndex];
        
        // Find Obsidian wiki-link images
        let match: RegExpExecArray | null;
        const obsidianRegex = new RegExp(OBSIDIAN_IMAGE_REGEX.source, 'gi');
        while ((match = obsidianRegex.exec(line)) !== null) {
            refs.push({
                fullMatch: match[0],
                imageName: match[1],
                line: lineIndex,
                column: match.index
            });
        }

        // Find standard markdown images
        const mdRegex = new RegExp(MARKDOWN_IMAGE_REGEX.source, 'gi');
        while ((match = mdRegex.exec(line)) !== null) {
            refs.push({
                fullMatch: match[0],
                imageName: match[2], // path is in group 2
                line: lineIndex,
                column: match.index
            });
        }
    }

    return refs;
}

function resolveImagePath(
    imageName: string, 
    workspaceRoot: string, 
    attachmentsFolder: string,
    documentUri: vscode.Uri
): string | null {
    // Try multiple resolution strategies
    const strategies: string[] = [];

    // 1. Relative to attachments folder from workspace root
    strategies.push(path.join(workspaceRoot, attachmentsFolder, imageName));

    // 2. Relative to attachments folder from document directory
    const docDir = path.dirname(documentUri.fsPath);
    strategies.push(path.join(docDir, attachmentsFolder, imageName));

    // 3. Relative to document directory
    strategies.push(path.join(docDir, imageName));

    // 4. Absolute path (if imageName is absolute)
    if (path.isAbsolute(imageName)) {
        strategies.push(imageName);
    }

    // 5. Search in workspace "Work" folder structure (for Obsidian vault)
    strategies.push(path.join(workspaceRoot, 'Work', attachmentsFolder, imageName));

    // Return the first path that exists
    for (const p of strategies) {
        if (fs.existsSync(p)) {
            return p;
        }
    }

    return null;
}

function getWorkspaceRoot(documentUri: vscode.Uri): string | null {
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(documentUri);
    if (workspaceFolder) {
        return workspaceFolder.uri.fsPath;
    }
    
    // Fallback to first workspace folder
    if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
        return vscode.workspace.workspaceFolders[0].uri.fsPath;
    }

    return null;
}

async function copyImageToClipboardNative(imagePath: string): Promise<void> {
    // Use PowerShell to copy image to clipboard on Windows
    const escapedPath = imagePath.replace(/'/g, "''");
    const psScript = `
        Add-Type -AssemblyName System.Windows.Forms
        Add-Type -AssemblyName System.Drawing
        $image = [System.Drawing.Image]::FromFile('${escapedPath}')
        [System.Windows.Forms.Clipboard]::SetImage($image)
        $image.Dispose()
    `;
    
    try {
        await execAsync(`powershell -NoProfile -Command "${psScript.replace(/"/g, '\\"').replace(/\n/g, ' ')}"`, {
            windowsHide: true
        });
    } catch (error) {
        throw new Error(`PowerShell clipboard operation failed: ${error}`);
    }
}

async function copyAllImagesToClipboard(openChat: boolean): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
    }

    if (editor.document.languageId !== 'markdown') {
        vscode.window.showWarningMessage('This command only works with Markdown files');
        return;
    }

    const document = editor.document;
    const text = document.getText();
    
    // Find all image references in the document
    const imageRefs = findImageReferences(text, document);
    
    if (imageRefs.length === 0) {
        vscode.window.showInformationMessage('No embedded images found in this document');
        return;
    }

    // Get configuration
    const config = vscode.workspace.getConfiguration('obsidianImageCopier');
    const attachmentsFolder = config.get<string>('attachmentsFolder', 'Attachments');
    const autoOpenChat = config.get<boolean>('autoOpenChat', true);

    // Resolve workspace root
    const workspaceRoot = getWorkspaceRoot(document.uri);
    if (!workspaceRoot) {
        vscode.window.showErrorMessage('Could not determine workspace root');
        return;
    }

    // Build list of valid image paths
    const validImagePaths: string[] = [];
    const imageNames: string[] = [];

    for (const ref of imageRefs) {
        const imagePath = resolveImagePath(ref.imageName, workspaceRoot, attachmentsFolder, document.uri);
        if (imagePath && fs.existsSync(imagePath)) {
            validImagePaths.push(imagePath);
            imageNames.push(ref.imageName);
        }
    }

    if (validImagePaths.length === 0) {
        vscode.window.showErrorMessage('No valid images found');
        return;
    }

    // Show quick pick with multi-select
    const items: vscode.QuickPickItem[] = imageNames.map((name, idx) => ({
        label: name,
        description: `Image ${idx + 1} of ${imageNames.length}`,
        picked: true // Pre-select all
    }));

    const selections = await vscode.window.showQuickPick(items, {
        placeHolder: 'Select images to combine and copy (all selected by default)',
        canPickMany: true,
        title: 'Obsidian Images - Multi-Select'
    });

    if (!selections || selections.length === 0) {
        return; // User cancelled
    }

    // Get selected image paths
    const selectedPaths: string[] = [];
    for (const sel of selections) {
        const idx = imageNames.indexOf(sel.label);
        if (idx !== -1) {
            selectedPaths.push(validImagePaths[idx]);
        }
    }

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Combining images...',
            cancellable: false
        }, async () => {
            if (selectedPaths.length === 1) {
                // Single image - just copy it
                await copyImageToClipboardNative(selectedPaths[0]);
            } else {
                // Multiple images - combine them vertically
                await combineAndCopyImages(selectedPaths);
            }
        });

        vscode.window.showInformationMessage(
            `📋 ${selectedPaths.length} image(s) combined and copied. Paste with Ctrl+V in chat.`
        );

        // Open Copilot chat if configured
        if (openChat && autoOpenChat) {
            await vscode.commands.executeCommand('workbench.action.chat.open');
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to combine/copy images: ${error}`);
    }
}

async function combineAndCopyImages(imagePaths: string[]): Promise<void> {
    // Create a temp script file to avoid command line length limits
    const tempDir = os.tmpdir();
    const scriptFile = path.join(tempDir, `obsidian-combine-${Date.now()}.ps1`);

    // Build PowerShell script with paths written to file
    const pathLines = imagePaths.map(p => `    '${p.replace(/'/g, "''")}'`).join(",\n");
    
    const psScript = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$imagePaths = @(
${pathLines}
)

$images = @()
$totalHeight = 0
$maxWidth = 0

# Load all images and calculate dimensions
foreach ($p in $imagePaths) {
    $img = [System.Drawing.Image]::FromFile($p)
    $images += $img
    $totalHeight += $img.Height
    if ($img.Width -gt $maxWidth) { $maxWidth = $img.Width }
}

# Create combined bitmap
$combined = New-Object System.Drawing.Bitmap($maxWidth, $totalHeight)
$graphics = [System.Drawing.Graphics]::FromImage($combined)
$graphics.Clear([System.Drawing.Color]::White)

# Draw each image
$yOffset = 0
foreach ($img in $images) {
    $graphics.DrawImage($img, 0, $yOffset)
    $yOffset += $img.Height
    $img.Dispose()
}

# Copy to clipboard
[System.Windows.Forms.Clipboard]::SetImage($combined)

# Cleanup
$graphics.Dispose()
$combined.Dispose()
`;

    try {
        // Write script to temp file
        fs.writeFileSync(scriptFile, psScript, 'utf8');
        
        // Execute the script file
        await execAsync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptFile}"`, {
            windowsHide: true,
            maxBuffer: 10 * 1024 * 1024 // 10MB buffer for large images
        });
        
        // Clean up script file
        try { fs.unlinkSync(scriptFile); } catch { /* ignore */ }
    } catch (error) {
        // Clean up script file on error too
        try { fs.unlinkSync(scriptFile); } catch { /* ignore */ }
        throw new Error(`Failed to combine images: ${error}`);
    }
}

export function deactivate() {
    // Cleanup if needed
}
