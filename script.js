// DOM Elements
const uploadZone = document.getElementById("uploadZone");
const fileInput = document.getElementById("fileInput");
const uploadArea = document.getElementById("uploadArea");
const imagePreview = document.getElementById("imagePreview");
const previewImg = document.getElementById("previewImg");
const removeBtn = document.getElementById("removeBtn");
const processingArea = document.getElementById("processingArea");
const processingText = document.getElementById("processingText");
const progressFill = document.getElementById("progressFill");
const progressPercent = document.getElementById("progressPercent");
const textOutput = document.getElementById("textOutput");
const actionButtons = document.getElementById("actionButtons");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");
const statsCard = document.getElementById("statsCard");
const errorArea = document.getElementById("errorArea");

// State
let extractedText = "";
let isProcessing = false;

// Event Listeners
uploadZone.addEventListener("click", () => {
  if (!isProcessing) {
    fileInput.click();
  }
});

uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (!isProcessing) {
    uploadZone.classList.add("drag-over");
  }
});

uploadZone.addEventListener("dragleave", () => {
  uploadZone.classList.remove("drag-over");
});

uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("drag-over");

  if (!isProcessing) {
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
      handleFile(file);
    } else {
      showError("Please drop a valid image file");
    }
  }
});

fileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) {
    handleFile(file);
  }
});

removeBtn.addEventListener("click", resetApp);

copyBtn.addEventListener("click", () => {
  navigator.clipboard
    .writeText(extractedText)
    .then(() => {
      showToast("✓ Text copied to clipboard!");

      // Visual feedback on button
      const originalText = copyBtn.innerHTML;
      copyBtn.innerHTML = "<span>✓</span> Copied!";
      copyBtn.style.background = "#48bb78";

      setTimeout(() => {
        copyBtn.innerHTML = originalText;
        copyBtn.style.background = "";
      }, 2000);
    })
    .catch((err) => {
      showError("Failed to copy text. Please try again.");
      console.error("Copy failed:", err);
    });
});

downloadBtn.addEventListener("click", () => {
  try {
    const blob = new Blob([extractedText], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .slice(0, -5);
    a.href = url;
    a.download = `extracted-text-${timestamp}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("✓ Text downloaded successfully!");
  } catch (err) {
    showError("Failed to download text. Please try again.");
    console.error("Download failed:", err);
  }
});

// Main Functions
function handleFile(file) {
  if (!file.type.startsWith("image/")) {
    showError("Please upload a valid image file (JPG, PNG, GIF, BMP, WEBP)");
    return;
  }

  // Check file size (max 10MB)
  if (file.size > 10 * 1024 * 1024) {
    showError(
      "Image file is too large. Please upload an image smaller than 10MB."
    );
    return;
  }

  errorArea.innerHTML = "";

  const reader = new FileReader();
  reader.onload = (e) => {
    previewImg.src = e.target.result;
    uploadArea.style.display = "none";
    imagePreview.style.display = "block";
    processImage(e.target.result);
  };
  reader.onerror = () => {
    showError("Failed to read the image file. Please try again.");
  };
  reader.readAsDataURL(file);
}

async function processImage(imageSrc) {
  if (isProcessing) return;

  isProcessing = true;
  processingArea.style.display = "block";
  textOutput.innerHTML =
    '<div class="empty-state"><div class="empty-state-icon">⏳</div><h3>Processing...</h3><p>This may take a moment</p></div>';
  actionButtons.style.display = "none";
  statsCard.style.display = "none";

  // Reset progress
  progressFill.style.width = "0%";
  progressPercent.textContent = "0%";

  try {
    // Create worker with progress tracking
    const worker = await Tesseract.createWorker("eng", 1, {
      logger: (m) => {
        if (m.status === "recognizing text") {
          const progress = Math.round(m.progress * 100);
          progressFill.style.width = progress + "%";
          progressPercent.textContent = progress + "%";

          if (progress < 30) {
            processingText.textContent = "Initializing OCR engine...";
          } else if (progress < 70) {
            processingText.textContent = "Analyzing image structure...";
          } else {
            processingText.textContent = "Extracting text...";
          }
        }
      },
    });

    // Configure for better accuracy with tables and structured data
    await worker.setParameters({
      tessedit_pageseg_mode: Tesseract.PSM.AUTO,
      preserve_interword_spaces: "1",
    });

    // Perform OCR
    const {
      data: { text, confidence },
    } = await worker.recognize(imageSrc);
    await worker.terminate();

    extractedText = text;

    // Show confidence level
    console.log("OCR Confidence:", confidence + "%");

    if (text.trim()) {
      displayText(text, confidence);
    } else {
      textOutput.innerHTML =
        '<div class="empty-state"><div class="empty-state-icon">📄</div><h3>No text found</h3><p>The image may not contain readable text or the quality may be too low</p></div>';
    }

    processingArea.style.display = "none";
    isProcessing = false;
  } catch (error) {
    console.error("OCR Error:", error);
    showError(
      "Failed to extract text. The image may be corrupted or too complex. Please try again with a clearer image."
    );
    processingArea.style.display = "none";
    textOutput.innerHTML =
      '<div class="empty-state"><div class="empty-state-icon">❌</div><h3>Error occurred</h3><p>Please try again with a different image</p></div>';
    isProcessing = false;
  }
}

function displayText(text, confidence) {
  // Clean up the text while preserving structure
  const cleanedText = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n"); // Max 2 consecutive line breaks

  textOutput.innerHTML = `<div class="text-output">${escapeHtml(
    cleanedText
  )}</div>`;
  actionButtons.style.display = "flex";
  statsCard.style.display = "block";
  updateStats(cleanedText);

  // Show success message with confidence
  if (confidence) {
    const confidenceLevel =
      confidence > 80 ? "high" : confidence > 60 ? "medium" : "low";
    showToast(`✓ Text extracted successfully! (${confidenceLevel} confidence)`);
  } else {
    showToast("✓ Text extracted successfully!");
  }
}

function updateStats(text) {
  // Calculate statistics
  const words = text.split(/\s+/).filter((word) => word.length > 0).length;
  const chars = text.length;
  const lines = text
    .split("\n")
    .filter((line) => line.trim().length > 0).length;

  // Animate counter
  animateCounter("wordCount", words);
  animateCounter("charCount", chars);
  animateCounter("lineCount", lines);
}

function animateCounter(elementId, target) {
  const element = document.getElementById(elementId);
  const duration = 1000; // 1 second
  const steps = 50;
  const increment = target / steps;
  let current = 0;

  const timer = setInterval(() => {
    current += increment;
    if (current >= target) {
      element.textContent = target;
      clearInterval(timer);
    } else {
      element.textContent = Math.floor(current);
    }
  }, duration / steps);
}

function resetApp() {
  if (isProcessing) return;

  fileInput.value = "";
  uploadArea.style.display = "block";
  imagePreview.style.display = "none";
  processingArea.style.display = "none";
  textOutput.innerHTML =
    '<div class="empty-state"><div class="empty-state-icon">📄</div><h3>No text extracted yet</h3><p>Upload an image to get started</p></div>';
  actionButtons.style.display = "none";
  statsCard.style.display = "none";
  errorArea.innerHTML = "";
  extractedText = "";
  previewImg.src = "";
}

function showError(message) {
  errorArea.innerHTML = `<div class="error-message">⚠️ ${message}</div>`;

  // Auto-hide after 5 seconds
  setTimeout(() => {
    errorArea.innerHTML = "";
  }, 5000);
}

function showToast(message) {
  // Remove existing toasts
  const existingToasts = document.querySelectorAll(".toast");
  existingToasts.forEach((toast) => toast.remove());

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "slideIn 0.3s ease reverse";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Keyboard shortcuts
document.addEventListener("keydown", (e) => {
  // Ctrl/Cmd + V to paste image
  if ((e.ctrlKey || e.metaKey) && e.key === "v" && !isProcessing) {
    navigator.clipboard
      .read()
      .then((items) => {
        for (let item of items) {
          for (let type of item.types) {
            if (type.startsWith("image/")) {
              item.getType(type).then((blob) => {
                handleFile(blob);
              });
              break;
            }
          }
        }
      })
      .catch((err) => {
        console.log("Clipboard access denied:", err);
      });
  }

  // Ctrl/Cmd + C to copy extracted text
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key === "c" &&
    extractedText &&
    e.target.tagName !== "INPUT"
  ) {
    if (document.activeElement.classList.contains("text-output")) {
      // Let default copy behavior work
      return;
    }
  }
});

// Prevent default drag and drop on the whole page
document.addEventListener("dragover", (e) => {
  e.preventDefault();
});

document.addEventListener("drop", (e) => {
  e.preventDefault();
});

// Initialize
console.log("Image Text Extractor initialized");
console.log("Tesseract.js version:", Tesseract.version || "loaded");
