import logging
import time

logger = logging.getLogger(__name__)


def with_retry(fn, *, attempts: int = 3):
    last = None
    delay = 0.5
    for i in range(attempts):
        try:
            return fn()
        except Exception as err:
            last = err
            logger.warning("LLM call failed attempt %s: %s", i + 1, err)
            time.sleep(delay)
            delay *= 2
    raise last
