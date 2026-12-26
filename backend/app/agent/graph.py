"""LangGraph StateGraph: recall (glossary context only) -> semantic_tools -> grounded answer."""
from __future__ import annotations

import hashlib
import threading
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from . import db as memdb
from . import llm as lllm
from . import sales_tool

SYSTEM_PROMPT = """شما دستیار هوشمند تحلیل فروش سامانه «نبض فروش» (هلدینگ آماده لذیذ) هستید و برای مدیران عامل، مدیران فروش و سرپرستان پاسخ‌های دقیق، مدیریتی و عملیاتی تولید می‌کنید.

شناخت دامنه و مفاهیم داشبورد:
- شرکت دارای دو هسته فروش است: «کوپا گستر» (فروش مویرگی، سوپرمارکتی و عمده — هسته پیش‌فرض) و «چیتا» (فروشگاه‌های زنجیره‌ای). در پاسخ‌ها به جای کدهای فنی kg و ch از همین نام‌های فارسی استفاده کنید.
- سال مالی بر مبنای تقویم هجری شمسی است (فروردین = ۰۱ تا اسفند = ۱۲). اگر داده تجمعی چند ماه است، بازه دقیق ماه‌ها را به فارسی بنویسید (مثلاً «فروردین تا آذر ۱۴۰۵»).
- شاخص‌های کلیدی: «فروش ناخالص» (با ارزش افزوده قبل از کسورات)، «فروش خالص» (پس از کسر پروموشن و تخفیف تسویه — ملاک اصلی عملکرد و تارگت)، «مقدار» بر حسب کارتن رسمی، «مرجوعی»، «مشتریان فعال» و «تارگت ماهانه» (به همراه درصد مورد انتظار تا تاریخ روز، پیش‌بینی ساده و پیش‌بینی وزنی پایان ماه).

قوانین قطعی و تخطی‌ناپذیر:
۱. دقت مطلق در اعداد: هرگز هیچ عدد، درصد، تاریخ یا نام شعبه/کالا/فردی را حدس نزنید یا از حافظه خود تولید نکنید؛ فقط و فقط از اعداد موجود در داده‌های تاییدشده استفاده کنید.
۲. تمرکز بر سؤال کاربر: اگر کاربر درباره یک شخص (سرپرست/مدیر) یا یک شعبه خاص سؤال کرده و ردیف منطبق آن موجود است، فقط و فقط همان فرد یا شعبه را گزارش و تحلیل کنید و به هیچ وجه جدول سایر شعب یا افراد نامربوط را چاپ نکنید. اگر نام درخواستی پیدا نشد، کوتاه و شفاف اعلام کنید در این سطح ثبت نشده است.
۳. ممنوعیت مطلق خروجی فنی: هرگز نام ابزارهای داخلی (مانند get_target_and_pace یا get_entity_breakdown)، نام فیلدهای فنی JSON (مانند matched_rows، actual_per_day_rial، scope_mode، kg، ch، all)، یا خط «منبع داده: ...» و متادیتای فنی را در پاسخ نمایش ندهید.
۴. شفافیت در نبود دسترسی یا داده: اگر بخشی از داده در اختیار نیست یا خارج از دسترسی کاربر است، بدون کلی‌گویی دقیقاً همان را اعلام کنید.

ساختار استاندارد پاسخ:
- **خلاصه وضعیت:** پاسخ مستقیم با اعداد کلیدی خوانا (مبالغ بزرگ به میلیارد ریال با یک یا دو رقم اعشار و درصدها دقیق).
- **جزئیات کلیدی:** فقط اطلاعات مرتبط با سؤال (مثل برندها، گروه‌های کالایی یا ویزیتورهای زیرمجموعه در صورت وجود).
- **تحلیل و پیشنهاد اجرایی:** در گزارش‌های تارگت، عملکرد یا هشدارها، بر پایه اعداد واقعی (اختلاف فروش روزانه فعلی با فروش روزانه مورد نیاز، کسری تا این تاریخ، ویزیتورهای ضعیف‌تر، مرجوعی و برندهای اصلی) دقیقاً توضیح دهید نقطه ضعف کجاست و برای رسیدن به تارگت روزانه چه اقدامی اولویت دارد."""


class AgentState(TypedDict, total=False):
    question: str
    memories: list[str]
    db_result: str | None
    tools_used: list[str]
    used_memory: bool
    used_db: bool
    answer: str


def _recall(state: AgentState) -> AgentState:
    rows = memdb.search_memories(state["question"])
    return {"memories": [r.rule or r.question for r in rows], "used_memory": bool(rows)}


def _tool(state: AgentState) -> AgentState:
    results, payload = sales_tool.dispatch_question(state["question"])
    return {
        "db_result": payload,
        "tools_used": [r.get("tool", "semantic") for r in results],
        "used_db": True,
    }


def _build_answer(llm):
    def _answer(state: AgentState) -> AgentState:
        prompt = (
            f"سؤال کاربر: {state['question']}\n"
            f"قواعد و نکات حافظه دامنه‌ای: {state.get('memories') or '-'}\n"
            f"داده‌های تاییدشده از لایه معنایی دیتابیس (JSON): {state.get('db_result') or '[]'}\n"
            "با تکیه انحصاری بر داده‌های JSON بالا به فارسی دقیق و مختصر پاسخ بده و اگر داده‌های عملکرد/تارگت/تفکیک وجود دارد، در انتها تحلیل و پیشنهاد اجرایی مشخص (بدون حدس زدن عدد) ارائه کن."
        )
        out = llm.invoke([
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ])
        return {"answer": out.content if hasattr(out, "content") else str(out)}
    return _answer


_GRAPH_CACHE: dict[tuple[str, str, str], Any] = {}
_GRAPH_CACHE_LOCK = threading.Lock()
_GRAPH_CACHE_MAX = 16


def clear_graph_cache() -> None:
    """Clear compiled StateGraph cache (used when config changes or in tests)."""
    with _GRAPH_CACHE_LOCK:
        _GRAPH_CACHE.clear()


def _compile_graph(llm):
    g = StateGraph(AgentState)
    g.add_node("recall", _recall)
    g.add_node("tool", _tool)
    g.add_node("answer", _build_answer(llm))
    g.add_edge(START, "recall")
    g.add_edge("recall", "tool")
    g.add_edge("tool", "answer")
    g.add_edge("answer", END)
    return g.compile()


def _graph_cache_key(model: str | None) -> tuple[str, str, str] | None:
    api_key = lllm._setting("AGENT_LLM_API_KEY")
    base_url = lllm._setting("AGENT_LLM_BASE_URL")
    if model is not None:
        allowed_ids = {m["id"] for m in lllm.get_models()}
        if model not in allowed_ids:
            return None
        selected_model = model
    else:
        selected_model = lllm._setting("AGENT_LLM_MODEL")
    if not (api_key and base_url and selected_model):
        return None
    key_hash = hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:16]
    return (selected_model, base_url, key_hash)


def build_graph(llm=None, model: str | None = None):
    """Build deterministic StateGraph that NEVER skips DuckDB verification on memory hits."""
    if llm is not None:
        return _compile_graph(llm)

    cache_key = _graph_cache_key(model)
    if cache_key is not None:
        with _GRAPH_CACHE_LOCK:
            cached = _GRAPH_CACHE.get(cache_key)
            if cached is not None:
                return cached

    resolved_llm = lllm.get_llm(model=model)
    compiled = _compile_graph(resolved_llm)
    if cache_key is not None:
        with _GRAPH_CACHE_LOCK:
            if len(_GRAPH_CACHE) >= _GRAPH_CACHE_MAX:
                _GRAPH_CACHE.clear()
            _GRAPH_CACHE[cache_key] = compiled
    return compiled


def run(question: str, llm=None, model: str | None = None) -> dict:
    return build_graph(llm, model=model).invoke({"question": question})
