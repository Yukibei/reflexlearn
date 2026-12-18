from .routes import router
from .resources import router as resources_router
from .sources import router as sources_router

router.include_router(resources_router)
router.include_router(sources_router)

__all__ = ["router"]
