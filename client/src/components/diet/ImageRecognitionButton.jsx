import { useState, useRef, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { Camera, Loader2, AlertCircle, CheckCircle2, Zap, Cloud, RefreshCw, X } from 'lucide-react';
import { baiduDishRecognize } from '../../services/imageRecognitionService.js';
import { estimateDietNutrition } from '../../services/dietLogService.js';
import './ImageRecognitionButton.css';

const IMAGENET_FOOD_MAP = {
  'broccoli': '西兰花',
  'cauliflower': '花椰菜',
  'cucumber': '黄瓜',
  'zucchini': '西葫芦',
  'bell_pepper': '甜椒',
  'mushroom': '蘑菇',
  'head_cabbage': '卷心菜',
  'artichoke': '洋蓟',
  'lemon': '柠檬',
  'orange': '橙子',
  'apple': '苹果',
  'granny_smith': '青苹果',
  'banana': '香蕉',
  'strawberry': '草莓',
  'pineapple': '菠萝',
  'watermelon': '西瓜',
  'pomegranate': '石榴',
  'fig': '无花果',
  'pizza': '披萨',
  'hamburger': '汉堡',
  'cheeseburger': '芝士汉堡',
  'hotdog': '热狗',
  'bagel': '贝果',
  'pretzel': '椒盐卷饼',
  'ice_cream': '冰淇淋',
  'ice_lolly': '冰棍',
  'dough': '面团',
  'mashed_potato': '土豆泥',
  'burrito': '墨西哥卷饼',
  'carbonara': '意面',
  'meat_loaf': '肉饼',
  'omelette': '煎蛋卷',
  'egg': '鸡蛋',
  'guacamole': '牛油果酱',
  'popcorn': '爆米花',
  'spaghetti_squash': '意面南瓜',
  'butternut_squash': '南瓜',
  'plate': '餐盘食物',
  'chocolate_sauce': '巧克力酱',
  'vinegar': '醋',
  'soy_sauce': '酱油',
  'coffee_mug': '咖啡',
  'teapot': '茶',
  'espresso': '浓缩咖啡',
  'cup': '饮品',
  'wine_bottle': '红酒',
  'beer_glass': '啤酒',
  'beer_bottle': '啤酒',
  'saltshaker': '调味品',
  'french_loaf': '法棍面包',
  'bakery': '烘焙食品',
  'confectionery': '糖果',
  'cheese': '奶酪',
  'chicken': '鸡肉',
  'fish': '鱼',
  'steak': '牛排',
  'beef': '牛肉',
  'pork': '猪肉',
  'rice': '米饭',
  'noodle': '面条',
};

const TF_TIMEOUT_MS = 5000;

function loadTFLocalWithTimeout(base64) {
  return new Promise((resolve) => {
    let resolved = false;
    let timer = null;

    const done = (result) => {
      if (resolved) return;
      resolved = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    timer = setTimeout(() => {
      done({ success: false, engine: 'tensorflow', message: '本地识别超时，切换云端识别' });
    }, TF_TIMEOUT_MS);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 224;
      canvas.height = 224;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 224, 224);

      import('@tensorflow/tfjs').then(tf => {
        if (resolved) return;
        const tensor = tf.browser.fromPixels(canvas)
          .toFloat()
          .expandDims(0);

        import('@tensorflow-models/mobilenet').then(mobilenetModule => {
          if (resolved) { try { tensor.dispose(); } catch(e) {} return; }
          mobilenetModule.load().then(model => {
            if (resolved) { try { tensor.dispose(); model.dispose(); } catch(e) {} return; }
            model.classify(tensor).then(predictions => {
              if (resolved) { try { tensor.dispose(); model.dispose(); } catch(e) {} return; }
              tensor.dispose();
              model.dispose();

              const foodPredictions = [];
              for (const pred of predictions) {
                const className = pred.className || '';
                const chineseName = IMAGENET_FOOD_MAP[className];
                if (chineseName) {
                  foodPredictions.push({
                    className,
                    name: chineseName,
                    confidence: pred.probability,
                  });
                }
              }

              if (foodPredictions.length > 0 && foodPredictions[0].confidence > 0.25) {
                done({
                  success: true,
                  engine: 'tensorflow',
                  name: foodPredictions[0].name,
                  confidence: Math.round(foodPredictions[0].confidence * 100),
                  calories: null,
                  message: '本地识别成功',
                });
              } else {
                done({
                  success: false,
                  engine: 'tensorflow',
                  message: '本地模型未匹配到食物，需要云端识别',
                });
              }
            }).catch(err => {
              done({ success: false, engine: 'tensorflow', message: 'TensorFlow模型分类失败: ' + err.message });
            });
          }).catch(err => {
            done({ success: false, engine: 'tensorflow', message: 'MobileNet模型加载失败' });
          });
        }).catch(err => {
          done({ success: false, engine: 'tensorflow', message: 'TensorFlow.js初始化失败' });
        });
      }).catch(err => {
        done({ success: false, engine: 'tensorflow', message: 'TensorFlow.js加载失败' });
      });
    };
    img.onerror = () => {
      done({ success: false, engine: 'tensorflow', message: '图片加载失败' });
    };
    img.src = base64;
  });
}

function ImageRecognitionButton({ date, onResult }) {
  const { token } = useSelector(s => s.auth);
  const [stage, setStage] = useState('idle');
  const [engineStatus, setEngineStatus] = useState('');
  const [result, setResult] = useState(null);
  const [imageSrc, setImageSrc] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  const reset = useCallback(() => {
    setStage('idle');
    setEngineStatus('');
    setResult(null);
    setImageSrc(null);
    setErrorMsg('');
  }, []);

  const handleFileSelect = useCallback(async (file) => {
    if (!file) return;

    setStage('loading');
    setEngineStatus('正在加载图片...');
    setErrorMsg('');

    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target.result;
      setImageSrc(base64);
      setEngineStatus('正在本地识别 (TensorFlow.js)...');

      let localResult = null;
      try {
        localResult = await loadTFLocalWithTimeout(base64);
      } catch {
        localResult = { success: false, engine: 'tensorflow', message: '本地识别异常' };
      }

      if (localResult && localResult.success) {
        setStage('done');
        setEngineStatus('TensorFlow.js 本地识别完成');
        setResult({
          foodName: localResult.name,
          calories: localResult.calories,
          engine: 'tensorflow',
          confidence: localResult.confidence,
        });
        return;
      }

      setEngineStatus('本地识别未匹配，正在调用百度云端识别...');

      try {
        const baiduResult = await baiduDishRecognize(token, base64);
        if (baiduResult.success) {
          if (baiduResult.mainDish) {
            const main = baiduResult.mainDish;
            const foodName = main.name;
            const calories = main.calories || null;

            setStage('done');
            setEngineStatus('百度云端精准识别完成');

            let caloriesFromEstimate = calories;
            if (!calories && foodName) {
              try {
                const estimate = await estimateDietNutrition(token, {
                  foodName,
                  quantity: '一份',
                  mealType: '午餐',
                });
                caloriesFromEstimate = estimate.calories || null;
              } catch { /* ignore */ }
            }

            setResult({
              foodName,
              calories: caloriesFromEstimate,
              engine: 'baidu',
              confidence: main.confidence || 0,
              allDishes: baiduResult.dishes,
              protein: main.protein || null,
              carbs: main.carbs || null,
              fat: main.fat || null,
            });
          } else {
            setStage('done');
            setEngineStatus('百度识别完成，AI将估算营养信息');
            setResult({
              foodName: null,
              calories: null,
              engine: 'baidu',
              confidence: 0,
              allDishes: baiduResult.dishes || [],
              protein: null,
              carbs: null,
              fat: null,
              needAiEstimate: true,
            });
          }
        } else {
          setStage('error');
          setErrorMsg(baiduResult.message || '未能识别到食物');
          setEngineStatus('');
        }
      } catch (err) {
        setStage('error');
        setErrorMsg(err.message || '识别失败');
        setEngineStatus('');
      }
    };
    reader.readAsDataURL(file);
  }, [token]);

  const handleFillForm = () => {
    if (!result) return;
    onResult(result);
    reset();
  };

  return (
    <div className="img-rec-btn-wrapper">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileSelect(file);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
      />

      {stage === 'idle' && (
        <button
          type="button"
          className="img-rec-trigger-btn"
          onClick={() => fileInputRef.current?.click()}
          title="拍照识别食物"
        >
          <Camera size={16} />
          <span>拍照识别</span>
        </button>
      )}

      {stage === 'loading' && (
        <div className="img-rec-loading-card">
          {imageSrc && (
            <div className="img-rec-preview-wrap">
              <img
                src={imageSrc}
                alt="识别中"
                className="img-rec-preview"
              />
              <div className="img-rec-preview-overlay">
                <Loader2 size={24} className="img-rec-spinner" />
              </div>
            </div>
          )}
          <div className="img-rec-loading-text">
            <Loader2 size={14} className="img-rec-spinner-small" />
            <span>{engineStatus}</span>
          </div>
          <div className="img-rec-engine-hint">
            <Zap size={12} /><span>本地 TensorFlow.js</span>
            <span className="img-rec-engine-dot">·</span>
            <Cloud size={12} /><span>云端 百度AI</span>
          </div>
          <button type="button" className="img-rec-cancel-btn" onClick={reset}>
            取消
          </button>
        </div>
      )}

      {stage === 'done' && result && (
        <div className="img-rec-result-card">
          <div className="img-rec-result-header">
            <CheckCircle2 size={18} className="img-rec-result-icon" />
            <span>识别完成</span>
            <button type="button" className="img-rec-close-btn" onClick={reset} title="关闭">
              <X size={16} />
            </button>
          </div>

          {imageSrc && (
            <div className="img-rec-preview-wrap img-rec-preview--small">
              <img src={imageSrc} alt={result.foodName} className="img-rec-preview" />
            </div>
          )}

          <div className="img-rec-result-body">
            <div className="img-rec-food-name">{result.foodName}</div>
            <div className="img-rec-result-meta">
              <span className={`img-rec-engine-badge img-rec-engine-badge--${result.engine}`}>
                {result.engine === 'tensorflow' ? (
                  <><Zap size={12} /> TensorFlow 本地</>
                ) : (
                  <><Cloud size={12} /> 百度云端</>
                )}
              </span>
              {result.confidence !== undefined && (
                <span className="img-rec-confidence">置信度 {result.confidence}%</span>
              )}
            </div>
            {result.calories && (
              <div className="img-rec-calories">参考热量：{result.calories} kcal</div>
            )}
            {result.allDishes && result.allDishes.length > 1 && (
              <div className="img-rec-all-dishes">
                <div className="img-rec-all-title">识别到的菜品：</div>
                {result.allDishes.map((d, i) => (
                  <span key={i} className="img-rec-dish-tag">{d.name}</span>
                ))}
              </div>
            )}
          </div>

          <div className="img-rec-result-actions">
            <button type="button" className="img-rec-fill-btn" onClick={handleFillForm}>
              填充到表单
            </button>
            <button type="button" className="img-rec-retry-btn" onClick={reset}>
              <RefreshCw size={14} />重新识别
            </button>
          </div>
        </div>
      )}

      {stage === 'error' && (
        <div className="img-rec-error-card">
          <AlertCircle size={18} className="img-rec-error-icon" />
          <div className="img-rec-error-text">{errorMsg}</div>
          <button type="button" className="img-rec-retry-btn" onClick={reset}>
            <RefreshCw size={14} />重试
          </button>
        </div>
      )}
    </div>
  );
}

export default ImageRecognitionButton;