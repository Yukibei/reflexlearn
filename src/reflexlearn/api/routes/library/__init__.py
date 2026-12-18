from .routes import router
from .tutorials import router as tutorials_router

router.include_router(tutorials_router)

__all__ = ["router"]
