import { findTagsInObjectURL } from './exif_helper';

// Exported helper for filename generation
export function generateImageFilename(directory, num) {
    return `${directory}image-${num.toString().padStart(3, '0')}.jpg`;
}

function addOnloadHandler(img, htmlImagesArray) {
    // Install both handlers on the same image whose src is set by the loader.
    /* eslint-disable no-param-reassign */
    img.onload = function () {
        htmlImagesArray.loaded(this);
    };
    img.onerror = function () {
        htmlImagesArray.loaded(this);
    };
    /* eslint-enable no-param-reassign */
}

const ImageLoader = {};
ImageLoader.load = function (directory, callback, offset, size, sequence, config) {
    const htmlImagesSrcArray = new Array(size);
    const htmlImagesArray = new Array(htmlImagesSrcArray.length);
    let i;
    let img;
    let num;

    if (sequence === false) {
        htmlImagesSrcArray[0] = directory;
    } else {
        for (i = 0; i < htmlImagesSrcArray.length; i++) {
            num = (offset + i);
            htmlImagesSrcArray[i] = generateImageFilename(directory, num);
        }
    }
    htmlImagesArray.notLoaded = [];
    htmlImagesArray.addImage = function (image) {
        htmlImagesArray.notLoaded.push(image);
    };
    htmlImagesArray.loaded = function (loadedImg) {
        const notloadedImgs = htmlImagesArray.notLoaded;
        for (let x = 0; x < notloadedImgs.length; x++) {
            if (notloadedImgs[x] === loadedImg) {
                notloadedImgs.splice(x, 1);
                for (let y = 0; y < htmlImagesSrcArray.length; y++) {
                    // Use encodeURI for matching filenames with spaces and special characters
                    const imgName = encodeURI(htmlImagesSrcArray[y].substr(htmlImagesSrcArray[y].lastIndexOf('/')));
                    if (loadedImg.src.lastIndexOf(imgName) !== -1) {
                        htmlImagesArray[y] = { img: loadedImg };
                        break;
                    }
                }
                break;
            }
        }
        if (notloadedImgs.length === 0) {
            if (typeof ENV !== 'undefined' && ENV.development && config?.debug?.showImageDetails) {
                const count = htmlImagesArray.length;
                const source = sequence === false ? directory : `${directory} (sequence)`;
                console.log(`Images loaded: ${count} image${count !== 1 ? 's' : ''} from ${source}`);
            }
            if (sequence === false) {
                findTagsInObjectURL(directory, ['orientation'])
                    .then((tags) => {
                        htmlImagesArray[0].tags = tags;
                        callback(htmlImagesArray);
                    }).catch((e) => {
                        console.log(e);
                        callback(htmlImagesArray);
                    });
            } else {
                callback(htmlImagesArray);
            }
        }
    };

    for (i = 0; i < htmlImagesSrcArray.length; i++) {
        img = new Image();
        htmlImagesArray.addImage(img);
        addOnloadHandler(img, htmlImagesArray);
        img.src = htmlImagesSrcArray[i];
    }
};

export default (ImageLoader);
