import { useState, useCallback } from 'react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { Download, FileImage, FileText, Loader, CheckCircle, XCircle } from 'lucide-react';

export default function ReportExportBar({ reportRef, fileName }) {
  const [exporting, setExporting] = useState(null);
  const [status, setStatus] = useState(null);

  const clearStatus = useCallback(() => {
    setTimeout(() => setStatus(null), 3000);
  }, []);

  const getReportElement = useCallback(() => {
    return reportRef?.current || document.getElementById('nutrition-report-content');
  }, [reportRef]);

  const exportImage = useCallback(async () => {
    const el = getReportElement();
    if (!el) return;

    setExporting('image');
    setStatus(null);

    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const link = document.createElement('a');
      link.download = `${fileName || '营养报告'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      setStatus({ type: 'success', text: '图片导出成功' });
    } catch (err) {
      console.error('导出图片失败:', err);
      setStatus({ type: 'error', text: '导出失败，请重试' });
    } finally {
      setExporting(null);
      clearStatus();
    }
  }, [getReportElement, fileName, clearStatus]);

  const exportPDF = useCallback(async () => {
    const el = getReportElement();
    if (!el) return;

    setExporting('pdf');
    setStatus(null);

    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      const pdf = new jsPDF('p', 'mm', 'a4');

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(
        canvas.toDataURL('image/png'),
        'PNG',
        0,
        position,
        imgWidth,
        imgHeight,
        undefined,
        'FAST'
      );
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = -(imgHeight - heightLeft);
        pdf.addPage();
        pdf.addImage(
          canvas.toDataURL('image/png'),
          'PNG',
          0,
          position,
          imgWidth,
          imgHeight,
          undefined,
          'FAST'
        );
        heightLeft -= pageHeight;
      }

      pdf.save(`${fileName || '营养报告'}.pdf`);
      setStatus({ type: 'success', text: 'PDF导出成功' });
    } catch (err) {
      console.error('导出PDF失败:', err);
      setStatus({ type: 'error', text: '导出失败，请重试' });
    } finally {
      setExporting(null);
      clearStatus();
    }
  }, [getReportElement, fileName, clearStatus]);

  return (
    <div className="export-bar">
      <div className="export-bar-left">
        <Download size={16} />
        <span className="export-bar-label">导出报告</span>
      </div>

      <div className="export-bar-right">
        {status && (
          <span className={`export-status export-status--${status.type}`}>
            {status.type === 'success' ? <CheckCircle size={14} /> : <XCircle size={14} />}
            {status.text}
          </span>
        )}

        <button
          className="export-btn export-btn--image"
          onClick={exportImage}
          disabled={!!exporting}
        >
          {exporting === 'image' ? (
            <Loader size={15} className="spin" />
          ) : (
            <FileImage size={15} />
          )}
          导出图片
        </button>

        <button
          className="export-btn export-btn--pdf"
          onClick={exportPDF}
          disabled={!!exporting}
        >
          {exporting === 'pdf' ? (
            <Loader size={15} className="spin" />
          ) : (
            <FileText size={15} />
          )}
          导出PDF
        </button>
      </div>
    </div>
  );
}