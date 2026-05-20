import {
  Salad, ChefHat, Apple, Heart, Dumbbell, Scale
} from 'lucide-react';
import './WelcomeScreen.css';

const QUICK_QUESTIONS = [
  { icon: Salad, label: '推荐减脂食谱', text: '帮我推荐一份健康的减脂一日三餐食谱' },
  { icon: ChefHat, label: '一日三餐营养搭配', text: '帮我设计一日三餐的营养搭配方案' },
  { icon: Apple, label: '糖尿病饮食建议', text: '糖尿病患者日常饮食需要注意什么？' },
  { icon: Heart, label: '减肥饮食方案', text: '我想健康减肥，帮我制定一个饮食方案' },
  { icon: Dumbbell, label: '健身增肌饮食', text: '健身增肌期间应该怎么吃？蛋白质怎么补充？' },
  { icon: Scale, label: '热量摄入分析', text: '帮我计算一下每日应该摄入多少热量比较合适' },
];

function WelcomeScreen({ onQuestionClick }) {
  return (
    <div className="welcome-screen">
      <div className="welcome-logo">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8h1a4 4 0 0 1 0 8h-1" /><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" /><line x1="6" y1="1" x2="6" y2="4" /><line x1="10" y1="1" x2="10" y2="4" /><line x1="14" y1="1" x2="14" y2="4" />
        </svg>
      </div>

      <h1 className="welcome-title">你好！我是你的健康饮食助手</h1>
      <p className="welcome-subtitle">有什么可以帮你的吗？</p>

      <div className="welcome-cards">
        {QUICK_QUESTIONS.map((item, idx) => (
          <button
            key={idx}
            className="welcome-card"
            onClick={() => onQuestionClick(item.text)}
          >
            <span className="welcome-card-icon">
              <item.icon size={18} />
            </span>
            <span className="welcome-card-label">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default WelcomeScreen;
