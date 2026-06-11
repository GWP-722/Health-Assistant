/**
 * ReceiptUploader 外卖订单截图上传组件
 *
 * 支持多种上传方式：点击选择文件、拖拽上传、粘贴图片、相机拍摄
 * 提供图片预览与解析状态反馈
 */

import { useState, useRef, useCallback } from 'react';
import { Upload, Camera, Clipboard, Image as ImageIcon, X } from 'lucide-react';
import './ReceiptUploader.css';

export default function ReceiptUploader({ onParse, isParsing }) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [statusText, setStatusText] = useState('');

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) {
        reject(new Error('请选择图片文件'));
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        reject(new Error('图片文件不能超过10MB'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.readAsDataURL(file);
    });
  }

  const handleFileSelected = useCallback(async (file) => {
    try {
      const base64 = await readFileAsBase64(file);
      setPreview(base64);
      setStatusText('图片已就绪，点击"开始解析"');
    } catch (err) {
      setStatusText(err.message);
    }
  }, []);

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelected(file);
    e.target.value = '';
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelected(file);
  };

  const handlePaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          handleFileSelected(file);
          break;
        }
      }
    }
  }, [handleFileSelected]);

  const handleCameraClick = () => {
    cameraInputRef.current?.click();
  };

  const handleCameraChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelected(file);
    e.target.value = '';
  };

  const handleStartParse = () => {
    if (!preview) return;
    setStatusText('正在解析订单信息…');
    onParse(preview);
  };

  const handleClear = () => {
    setPreview(null);
    setStatusText('');
  };

  return (
    <div className="receipt-uploader" onPaste={handlePaste} tabIndex={0}>
      {!preview ? (
        <div
          className={`upload-dropzone ${dragActive ? 'upload-dropzone--active' : ''}`}
          onClick={handleClick}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="upload-file-input"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleCameraChange}
            className="upload-file-input"
          />

          <div className="upload-icon-area">
            <div className="upload-icon-circle">
              <ImageIcon size={36} />
            </div>
          </div>

          <h3 className="upload-title">上传外卖订单截图</h3>
          <p className="upload-desc">支持美团、饿了么订单截图，自动识别菜品信息</p>

          <div className="upload-actions">
            <button
              type="button"
              className="upload-action-btn"
              onClick={(e) => { e.stopPropagation(); handleClick(); }}
            >
              <Upload size={16} />
              <span>选择文件</span>
            </button>
            <button
              type="button"
              className="upload-action-btn"
              onClick={(e) => { e.stopPropagation(); handleCameraClick(); }}
            >
              <Camera size={16} />
              <span>拍照</span>
            </button>
          </div>

          <p className="upload-hint">
            <Clipboard size={12} />
            也可直接粘贴截图 (Ctrl+V)
          </p>
        </div>
      ) : (
        <div className="upload-preview">
          <div className="preview-image-wrap">
            <img src={preview} alt="订单截图预览" className="preview-image" />
            {!isParsing && (
              <button className="preview-remove-btn" onClick={handleClear} title="重新选择">
                <X size={16} />
              </button>
            )}
          </div>

          <div className="preview-actions">
            {isParsing ? (
              <div className="preview-parsing">
                <div className="parsing-spinner" />
                <span>{statusText || '正在解析中...'}</span>
              </div>
            ) : (
              <>
                <button className="preview-btn preview-btn--primary" onClick={handleStartParse}>
                  开始解析
                </button>
                <button className="preview-btn" onClick={handleClear}>
                  重新选择
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {statusText && !isParsing && preview && (
        <p className="upload-status">{statusText}</p>
      )}
    </div>
  );
}
