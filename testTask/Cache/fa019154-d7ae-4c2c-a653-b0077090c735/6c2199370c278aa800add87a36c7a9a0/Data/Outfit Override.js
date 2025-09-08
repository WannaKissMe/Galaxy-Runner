const remoteMediaModule = require('LensStudio:RemoteMediaModule');
const bitmojiModule = require('LensStudio:BitmojiModule');

/*
@typedef OutfitType 
@property {string} type = "mannequin-with-head-center" { "widget":"combobox", "values":[{"label": "Outfit", "value": "mannequin-with-head-center"}, {"label":"Top", "value":"top"}, {"label":"Bottom", "value":"bottom"}, {"label":"Dress", "value":"dress"}, {"label":"Footwear", "value":"footwear"}, {"label":"Bag", "value":"bag"}, {"label":"Outerwear", "value":"outerwear"}, {"label":"Glasses", "value":"glasses"}]}
*/

// @input string outfitOverrideParameters 
// @input OutfitType[] outfitOverrideList 

const fixType = {
    "bottom": "bottomWear",
    "bottomwear": "bottomWear",
    "footwear": "footWear",
    "outerwear": "outerWear"
}

let parametersList = "{items:[]}";

const initParamters = () => {
    if (script.outfitOverrideParameters) {
        parametersList = JSON.parse(script.outfitOverrideParameters).items.filter((item) => {
            return script.outfitOverrideList.find((other) => other.type == item.globalType);
        });
    } else {
        parametersList = [];
    }
}

initParamters();

script.setOutfitOverrideList = (list) => {
    script.outfitOverrideList = list;
    initParamters();
}

script.setOutfitOverrideParameters = (parameters) => {
    script.outfitOverrideParameters = parameters;
    initParamters();
}

async function downloadBitmojiParts(user, isGlasses = false, materialHolder) {
    if (!user) {
        user = null;
    }
    
    let options = Bitmoji3DOptions.create();
    options.user = user;

    if (isGlasses) {
        const glasses = parametersList.find((params) => params.type == "glasses");
        if (!glasses) {
            return { clothes: null, extras: null };
        } else if (glasses && glasses.optionId) {
            options = addGlassesToOptions(options, glasses.optionId);
        } else if (glasses && glasses.optionId == "") {
            return { clothes: null, extras: null };
        }
    } else {
        filteredList = parametersList.filter((params) => params.type != "glasses");        
        if (filteredList.length > 0) {
            parametersList.forEach((params) => {
                options = modifyOptions(options, params);
            });
        } else {
            return { clothes: null, extras: null }
        }
    }
    
    const bitmoji3DResource = await getBitmojiResource(options);
    const gltfAsset = await download3DAsset(bitmoji3DResource);
    return await instantiateGLTFAsset(gltfAsset, materialHolder);
}

script.modifyBitmoji3DOptions = (options) => {
    try {
        const filteredList = parametersList.filter((params) => params.type != "glasses");
        if (filteredList.length == 0) {
            return options;
        }
        
        var customParams = options.customParams;
        if (!customParams) {
            customParams = Bitmoji3DOptions.CustomParams.create();
        }
    
        customParams.clothingType = Bitmoji3DOptions.ClothingType.SplitClothes;
        
        const footwear = parametersList.find((params) => params.type == "footwear" || params.type == "footWear");
        if (footwear) {
          
            var params = Bitmoji3DOptions.ParamSet.create(); 
    
            params.optionId = footwear.optionId;
            
            if (footwear.params) {
                params.params = JSON.parse(footwear.params);
            }
            customParams.footWear = params;
        }    
        
        options.customParams = customParams;
        options.requestType = Bitmoji3DOptions.RequestType.Custom;
    } catch(erorr) {
        print(error.message);
        print(error.stack);
    }
    
    return options;
}

script.modifyBitmoji3DAvatar = async (bitmoji) => {
    try {
        bitmoji.getAvatar().enabled = false;
        const user = bitmoji.getUser();
        const glassesPromise = downloadBitmojiParts(user, true, bitmoji.materialHolder);
        const clothesPromise = downloadBitmojiParts(user, false, bitmoji.materialHolder);
        
        const [glassesResult, clothesResult] = await Promise.all([glassesPromise, clothesPromise]);
        
        if (glassesResult.clothes) {
            processClothes(bitmoji, glassesResult.clothes, glassesResult.extras, ["universal_head_glasses_GRP"], false);
            glassesResult.clothes.enabled = false;
            const skinNode = findSceneObjectInHierarchy(
                glassesResult.clothes,
                (sceneObject) => {
                    return !!sceneObject.getComponent("Skin");
                }
            );
            skinNode.getChild(0).destroy();
            skinNode.setParent(bitmoji.getAvatar());
            glassesResult.clothes.destroy();
        } else { 
            const glasses = parametersList.find((params) => params.type == "glasses");
            if (glasses && glasses.optionId == "") {
                const glassesObj = findByName(bitmoji.getAvatar(), "universal_head_glasses_GRP");
                if (glassesObj) {
                    glassesObj.destroy();
                }
            }
        }

        if (clothesResult.clothes) {
            processClothes(bitmoji, clothesResult.clothes, clothesResult.extras, ["clothes_GRP"], true);
            clothesResult.clothes.enabled = false;
            const skinNode = findSceneObjectInHierarchy(
                clothesResult.clothes,
                (sceneObject) => {
                    return !!sceneObject.getComponent("Skin");
                }
            );
            skinNode.getChild(0).destroy();
            skinNode.setParent(bitmoji.getAvatar());
            clothesResult.clothes.destroy();
        }
        bitmoji.getAvatar().enabled = true;
    } catch (error) {
        print(error.message);
        print(error.stack);
    }
}

const addGlassesToOptions = (options, optionId) => {
    var customParams = options.customParams;
    if (!customParams) {
        customParams = Bitmoji3DOptions.CustomParams.create();
    }

    customParams.clothingType = Bitmoji3DOptions.ClothingType.SplitClothes;
    customParams.avatarScope = Bitmoji3DOptions.AvatarScope.Glasses;

    customParams["glasses"] = optionId;

    options.customParams = customParams;
    options.requestType = Bitmoji3DOptions.RequestType.Custom;

    return options;
}

const modifyOptions = (options, args) => {
    if (args.type in fixType) {
        args.type = fixType[args.type];
    }
    
    // ignore glasses, download them in separate request
    if (args.type == "glasses") {
        return options;
    }    
    
    var customParams = options.customParams;
    if (!customParams) {
        customParams = Bitmoji3DOptions.CustomParams.create();
    }

    customParams.clothingType = Bitmoji3DOptions.ClothingType.SplitClothes;
    customParams.avatarScope = Bitmoji3DOptions.AvatarScope.Clothes;
    
    var params = Bitmoji3DOptions.ParamSet.create(); 
    
    params.optionId = args.optionId;
    if (args.params) {
        params.params = JSON.parse(args.params);
    }

    customParams[args.type] = params;

    options.customParams = customParams;
    options.requestType = Bitmoji3DOptions.RequestType.Custom;

    return options;
}

function processClothes(bitmoji, clothes, clothesExtras, nodeGroupNames, clearFaces) {
    const bitmojiAvatar = bitmoji.getAvatar();
    const bitmojiExtras = JSON.parse(bitmoji.getExtras());
    
    patchNodes(clothes, bitmojiAvatar, nodeGroupNames, bitmojiAvatar.getParent().layer, bitmoji.getRenderOrder(), bitmoji.getShadowsEnabled());
    remapSkinBones(clothes, bitmojiAvatar);
    
    if (clearFaces) {
        facesCleanup(bitmojiAvatar, bitmojiExtras, clothesExtras);
    }
    clothes.enabled = true;
}

// Bitmoji Download {

async function getBitmojiResource(options) {
    return new Promise(function (resolve, reject) {
        bitmojiModule.requestBitmoji3DResourceWithOptions(options, resolve);
    });
}

async function download3DAsset(bitmoji3DResource) {
    return new Promise(function (resolve, reject) {
        remoteMediaModule.loadResourceAsGltfAsset(
            bitmoji3DResource,
            resolve,
            reject
        );
    });
}

async function instantiateGLTFAsset(gltfAsset, materialHolder) {
    return new Promise((resolve, reject) => {
        let settings = GltfSettings.create();
        settings.convertMetersToCentimeters = true;
        settings.optimizeGeometry = true;
        settings.storeTriangleOrder = true;
        
        gltfAsset.tryInstantiateAsync(
            script.getSceneObject(),
            materialHolder,
            (avatar) => {
                avatar.enabled = false;
                resolve({ clothes: avatar, extras: JSON.parse(gltfAsset.extras) });
            
            }, 
            (error) => {
                reject(error);
            }, 
            () => {
                
            },
            settings
        );
    });  
}

// } Bitmoji Download

// Cloths Post-Processing {

const facesCleanup = (bitmojiAvatar, bitmojiExtras, clothesExtras) => {
    const facesToDelete = new Set(
        clothesExtras.bodyFacesToDelete || []
    );
        
    const avatarBodyEntity = findSceneObjectInHierarchy(
        bitmojiAvatar,
        (sceneObject) => sceneObject.name === "body_GEO"
    );

    const bodyMesh =
        avatarBodyEntity.getComponent("RenderMeshVisual").mesh;
        
    const bodyIndices = bodyMesh.extractIndices();
        
    const bodyTriangleOrder = bitmojiExtras.triangleOrder ? bitmojiExtras.triangleOrder[bodyMesh.name] : undefined;
   
    const newBodyIndices = [];
    const numFaces = bodyIndices.length / 3;
    for (let faceId = 0; faceId < numFaces; faceId++) {
        const originalFaceId = bodyTriangleOrder ? bodyTriangleOrder[faceId] : faceId;
        
       if (facesToDelete.has(originalFaceId)) {
            newBodyIndices.push(0);
            newBodyIndices.push(0);
            newBodyIndices.push(0);
        } else {
            newBodyIndices.push(bodyIndices[faceId * 3]);
            newBodyIndices.push(bodyIndices[faceId * 3 + 1]);
            newBodyIndices.push(bodyIndices[faceId * 3 + 2]);
        }
    }
        
    const meshBuilder = MeshBuilder.createFromMesh(bodyMesh);

    meshBuilder.eraseIndices(0, meshBuilder.getIndicesCount());
    meshBuilder.appendIndices(newBodyIndices);
    
    avatarBodyEntity.getComponent("RenderMeshVisual").mesh = meshBuilder.getMesh();
    
    meshBuilder.updateMesh();
}

const remapSkinBones = (patchSceneObject, avatarSceneObject) => {
    const patchSkinNode = findSceneObjectInHierarchy(
        patchSceneObject,
        (sceneObject) => {
            return !!sceneObject.getComponent("Skin");
        }
    );
    const avatarSkinNode = findSceneObjectInHierarchy(
        avatarSceneObject,
        (sceneObject) => {
            return !!sceneObject.getComponent("Skin");
        }
    );
    if (!patchSkinNode || !avatarSkinNode) {
        const errorMessage = "Skin node not found in patch or avatar";
        // print(errorMessage);
        throw new Error(errorMessage);
    }
    const patchSkin = patchSkinNode.getComponent("Skin");
    const avatarSkin = avatarSkinNode.getComponent("Skin");
    // print(`Bones: ${patchSkin.getSkinBoneNames()}`);
    
    for (const boneName of patchSkin.getSkinBoneNames()) {
        const avatarBoneNode = avatarSkin.getSkinBone(boneName);
        patchSkin.setSkinBone(boneName, avatarBoneNode);
    }
};

const fixRenderLayer = (root, layer) => {
    fixGroup(root, (so) => { so.layer = layer; })
}

const fixCastShadows = (root, castShadows) => {
    fixGroup(root, (so) => {
        const rmv = so.getComponent("RenderMeshVisual");
        if (rmv) {
            rmv.meshShadowMode = castShadows ? MeshShadowMode.Caster : MeshShadowMode.None;
        }
    });
}

const fixRenderOrder = (root, renderOrder) => {
    fixGroup(root, (so) => {       
        const rmv = so.getComponent("RenderMeshVisual");
        if (rmv) {
            rmv.renderOrder = renderOrder;
        }
    });
}

const fixGroup = (sceneObject, func) => {
    func(sceneObject);
    sceneObject.children.forEach((child) => {
        fixGroup(child, func);
    });
}

const patchNodes = (
    patchSceneObject,
    avatarSceneObject,
    nodeGroupNames,
    renderLayer,
    renderOrder,
    castShadows
) => {
    for (const nodeGroupName of nodeGroupNames) {
        //print(`Patch node group ${nodeGroupName}`);
        const patchGroupNode = findByName(patchSceneObject, nodeGroupName);
        const avatarGroupNode = findByName(avatarSceneObject, nodeGroupName);

        if (avatarGroupNode) {
            const parent = avatarGroupNode.getParent();
            if (!parent) {
                //print(`Avatar group node ${nodeGroupName} has no parent`);
                continue;
            }

            // Remove current group node
            //print(`Destroying old avatar group node ${nodeGroupName}`);
            avatarGroupNode.destroy();

            // Add new group node
            if (patchGroupNode) {
                // print(`Set patch group node ${nodeGroupName} parent to ${parent.name} in avatar scene object`);
                fixRenderLayer(patchGroupNode, renderLayer);
                fixRenderOrder(patchGroupNode, renderOrder);
                fixCastShadows(patchGroupNode, castShadows);
                patchGroupNode.setParent(parent);
            }
        } else if (patchGroupNode) {
            const patchGroupNodeParent = patchGroupNode.getParent();
            if (!patchGroupNodeParent) {
                // print(`Patch group node ${nodeGroupName} has no parent`);
                continue;
            }
            const avatarNodeParent = findByName(
                avatarSceneObject,
                patchGroupNodeParent.name
            );
            if (!avatarNodeParent) {
                //print(`Avatar node parent ${patchGroupNodeParent.name} not found`);
                continue;
            }
            fixRenderLayer(patchGroupNode, renderLayer);
            fixRenderOrder(patchGroupNode, renderOrder);
            fixCastShadows(patchGroupNode, castShadows);
            
            //print(`Adding new patch group to avatar ${nodeGroupName}`);
            patchGroupNode.setParent(avatarNodeParent);
        } else {
            //print(`No ${nodeGroupName} node group found in patch scene object or avatar scene object`);
        }
    }
};

// } Cloths Post-Processing 

// Utils {

function findByName(node, name) {
    if (node.name === name) {
        return node;
    }
    for (const child of node.children) {
        const found = findByName(child, name);
        if (found) {
            return found;
        }
    }
    return undefined;
}

function findSceneObjectInHierarchy(node, predicate) {
    if (predicate(node)) {
        return node;
    }
    for (const child of node.children) {
        const found = findSceneObjectInHierarchy(child, predicate);
        if (found) {
            return found;
        }
    }
    return undefined;
}

// } Utils
