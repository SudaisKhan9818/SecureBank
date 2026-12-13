"""Stateless LangGraph for the approved-knowledge-only SecurePay RAG flow."""

from langgraph.graph import END, START, StateGraph

from nodes.fallback import fallback_node
from nodes.generate import generate_node
from nodes.output_guard import output_guard_node
from nodes.relevance import relevance_node, route_after_relevance
from nodes.retrieve import retrieve_node
from nodes.social import social_node
from nodes.validate import route_after_validation, validate_node
from state import RagState


def build_graph():
    builder = StateGraph(RagState)
    builder.add_node("validate", validate_node)
    builder.add_node("retrieve", retrieve_node)
    builder.add_node("relevance", relevance_node)
    builder.add_node("generate", generate_node)
    builder.add_node("output_guard", output_guard_node)
    builder.add_node("fallback", fallback_node)
    builder.add_node("social", social_node)

    builder.add_edge(START, "validate")
    builder.add_conditional_edges(
        "validate",
        route_after_validation,
        {"retrieve": "retrieve", "fallback": "fallback", "social": "social"},
    )
    builder.add_edge("retrieve", "relevance")
    builder.add_conditional_edges(
        "relevance",
        route_after_relevance,
        {"generate": "generate", "fallback": "fallback"},
    )
    builder.add_edge("generate", "output_guard")
    builder.add_edge("output_guard", END)
    builder.add_edge("fallback", END)
    builder.add_edge("social", END)

    # Deliberately no checkpointer, memory store, tools, or app/backend clients.
    return builder.compile()


rag_graph = build_graph()
