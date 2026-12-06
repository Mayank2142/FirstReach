import publishedCatalog from "../public/catalog/v1.json";
import { readCatalog } from "../src/domain/catalog";
import { handleRequest, type Environment } from "./api";

const catalog = readCatalog(publishedCatalog);

export default {
  fetch(request: Request, environment: Environment) {
    return handleRequest(request, environment, catalog);
  },
};
